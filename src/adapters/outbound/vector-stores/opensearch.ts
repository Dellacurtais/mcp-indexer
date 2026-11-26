import type {
  OpenSearchClientShape,
  VectorStore,
} from '../../../application/ports/interfaces/legacy-vector-store.js';
import type { VectorMatch, VectorRecord } from '../../../domain/code/interfaces/index.js';

export class OpenSearchVectorStore implements VectorStore {
  private endpoint: string;
  private region: string;
  private indexName: string;
  private accessKeyId?: string;
  private secretAccessKey?: string;
  private sessionToken?: string;
  private serviceName: 'es' | 'aoss';
  private clientPromise: Promise<OpenSearchClientShape> | null = null;
  private ensured = false;

  constructor(opts: {
    endpoint: string;
    region: string;
    indexName?: string;
    accessKeyId?: string;
    secretAccessKey?: string;
    sessionToken?: string;
    /** 'es' for OpenSearch Service, 'aoss' for Serverless. Affects SigV4 service name + supported ops. */
    serviceName?: 'es' | 'aoss';
  }) {
    this.endpoint = opts.endpoint.replace(/\/$/, '');
    this.region = opts.region;
    this.indexName = opts.indexName ?? 'mcp-code-index';
    this.accessKeyId = opts.accessKeyId;
    this.secretAccessKey = opts.secretAccessKey;
    this.sessionToken = opts.sessionToken;
    this.serviceName = opts.serviceName ?? 'aoss';
  }

  private async getClient(): Promise<OpenSearchClientShape> {
    if (!this.clientPromise) {
      this.clientPromise = (async () => {
        try {
          const modName = '@opensearch-project/opensearch';
          const awsModName = '@opensearch-project/opensearch/aws';
          const credProviderName = '@aws-sdk/credential-provider-node';
          const mod = (await import(/* @vite-ignore */ modName)) as {
            Client: new (opts: unknown) => OpenSearchClientShape;
          };
          const awsMod = (await import(/* @vite-ignore */ awsModName)) as {
            AwsSigv4Signer: (opts: unknown) => Record<string, unknown>;
          };

          // Credentials: explicit opts → default AWS provider chain
          // (env → shared config → ECS/EC2 metadata). Matching the Bedrock
          // provider's behavior so users set one set of creds in .env and
          // both services pick them up.
          const credentialsProvider =
            this.accessKeyId && this.secretAccessKey
              ? async () => ({
                  accessKeyId: this.accessKeyId!,
                  secretAccessKey: this.secretAccessKey!,
                  sessionToken: this.sessionToken,
                })
              : (
                  (await import(/* @vite-ignore */ credProviderName)) as {
                    defaultProvider: () => () => Promise<unknown>;
                  }
                ).defaultProvider();

          return new mod.Client({
            ...awsMod.AwsSigv4Signer({
              region: this.region,
              service: this.serviceName,
              getCredentials: credentialsProvider,
            }),
            node: this.endpoint,
          });
        } catch (e) {
          throw new Error(
            `OpenSearch vector store requires @opensearch-project/opensearch and ` +
              `@aws-sdk/credential-provider-node. Install with: ` +
              `pnpm add @opensearch-project/opensearch @aws-sdk/credential-provider-node ` +
              `(${(e as Error).message})`,
          );
        }
      })();
    }
    return this.clientPromise as Promise<OpenSearchClientShape>;
  }

  private async ensureIndex(dim: number): Promise<void> {
    if (this.ensured) return;
    const client = await this.getClient();
    try {
      const exists = await client.indices.exists({ index: this.indexName });
      if (exists.statusCode === 404) {
        await client.indices.create({
          index: this.indexName,
          body: {
            settings: { index: { knn: true } },
            mappings: {
              properties: {
                vector: {
                  type: 'knn_vector',
                  dimension: dim,
                  method: {
                    name: 'hnsw',
                    space_type: 'cosinesimil',
                    engine: 'nmslib',
                  },
                },
                project_name: { type: 'keyword' },
                type: { type: 'keyword' },
                ref_id: { type: 'keyword' },
                namespace: { type: 'keyword' },
              },
            },
          },
        });
      }
      this.ensured = true;
    } catch (e) {
      // On Serverless, `indices.exists` sometimes 403s when the index is
      // still being created — treat that as "probably fine, try again on
      // next call".
      console.error('[opensearch] ensureIndex failed:', (e as Error).message);
    }
  }

  async upsert(records: VectorRecord[], namespace?: string): Promise<number> {
    if (records.length === 0) return 0;
    await this.ensureIndex(records[0].values.length);
    const client = await this.getClient();

    // Bulk body: alternating action + document lines. We use `index` (not
    // `create`) so re-embedding overwrites the previous vector.
    const body: unknown[] = [];
    for (const r of records) {
      body.push({ index: { _index: this.indexName, _id: r.id } });
      body.push({ vector: r.values, ...r.metadata, ...(namespace ? { namespace } : {}) });
    }

    const resp = await client.bulk({ body });
    if (resp.body.errors) {
      throw new Error(`OpenSearch bulk upsert had errors: ${JSON.stringify(resp.body.items).slice(0, 500)}`);
    }
    return records.length;
  }

  async search(
    queryVector: number[],
    options?: { topK?: number; filter?: Record<string, string>; namespace?: string },
  ): Promise<VectorMatch[]> {
    const client = await this.getClient();
    const topK = options?.topK ?? 20;

    // k-NN query with optional boolean filter by project/type/namespace. We use
    // the filter inside the knn clause (post-filter pattern) because pre-filter
    // requires the `lucene` engine which isn't universally available.
    const effectiveFilter: Record<string, string> = { ...(options?.filter ?? {}) };
    if (options?.namespace) effectiveFilter.namespace = options.namespace;
    const knnQuery: Record<string, unknown> = { vector: queryVector, k: topK };
    if (Object.keys(effectiveFilter).length > 0) {
      knnQuery.filter = {
        bool: {
          must: Object.entries(effectiveFilter).map(([key, value]) => ({
            term: { [key]: value },
          })),
        },
      };
    }

    const resp = await client.search({
      index: this.indexName,
      body: {
        size: topK,
        query: { knn: { vector: knnQuery } },
      },
    });

    return resp.body.hits.hits.map((h) => {
      const src = h._source ?? {};
      const metadata: Record<string, string> = {};
      for (const [k, v] of Object.entries(src)) {
        if (k === 'vector') continue;
        if (v === null || v === undefined) continue;
        metadata[k] = typeof v === 'string' ? v : String(v);
      }
      return { id: h._id, score: h._score, metadata };
    });
  }

  async deleteByIds(ids: string[], _namespace?: string): Promise<number> {
    if (ids.length === 0) return 0;
    const client = await this.getClient();
    // Serverless does not support `delete_by_query`; per-id delete is the
    // reliable path. Batched sequentially — order-sensitive anyway.
    let count = 0;
    for (const id of ids) {
      try {
        await client.delete({ index: this.indexName, id });
        count++;
      } catch {
        /* ignore individual miss — vector may already be gone */
      }
    }
    return count;
  }

  /**
   * Drop a namespace via delete_by_query on the `namespace` keyword. Only
   * available on managed OpenSearch ('es'); Serverless ('aoss') doesn't
   * support delete_by_query, so callers there fall back to per-id deleteByIds.
   */
  async deleteNamespace(namespace: string): Promise<number> {
    if (this.serviceName === 'aoss') {
      throw new Error('OpenSearch Serverless (aoss) has no delete_by_query; use deleteByIds');
    }
    const client = await this.getClient();
    if (!client.deleteByQuery) {
      throw new Error('OpenSearch client lacks deleteByQuery');
    }
    await client.deleteByQuery({
      index: this.indexName,
      body: { query: { term: { namespace } } },
    });
    return 1;
  }

  async isAvailable(): Promise<boolean> {
    try {
      const client = await this.getClient();
      await client.ping();
      return true;
    } catch {
      return false;
    }
  }
}
