import type {
  CollectionActions,
  CollectionSearchOptions,
  WithCollections,
} from '../ports/interfaces/collections.js';
import { bounded } from '../../domain/retrieval/utils/text.js';
import { DEFAULT_COLLECTION_SEARCH_LIMIT, MAX_COLLECTION_SEARCH_LIMIT } from './constants/search-limits.js';

export class ManageCollections implements CollectionActions {
  constructor(
    private readonly withCollections: WithCollections,
    private readonly maxHits = MAX_COLLECTION_SEARCH_LIMIT,
  ) {}

  list() {
    return this.withCollections(({ documents }) => documents.collections());
  }

  status(name: string) {
    return this.withCollections(({ documents, generations }) => {
      const collection = documents.require(name);
      const scope = `docs:${collection.id}` as const;
      return {
        collection,
        sources: documents.sources(collection.id),
        passages: documents.count(collection.id),
        active: generations.active(scope),
        profile: generations.profile(scope),
      };
    });
  }

  add(name: string, source: string, depth?: number, pages?: number) {
    return this.withCollections((workspace) => workspace.add(name, source, depth, pages));
  }

  link(name: string, path: string, enabled = true) {
    return this.withCollections((workspace) =>
      workspace.transaction(() => {
        const collection = workspace.documents.require(name);
        const { project } = workspace.projects.register(path);
        workspace.documents.link(collection.id, project.id, enabled);
        return { project: project.name, linked: enabled };
      }),
    );
  }

  configure(name: string, profile: string, options: Record<string, unknown>) {
    return this.withCollections((workspace) =>
      workspace.configure(`docs:${workspace.documents.require(name).id}`, profile, options),
    );
  }

  index(name: string, embeddings = true) {
    return this.withCollections(({ ingest, documents }) =>
      ingest.execute(documents.require(name), embeddings),
    );
  }

  search(name: string, query: string, options: CollectionSearchOptions) {
    const limit = bounded(options.limit, DEFAULT_COLLECTION_SEARCH_LIMIT, this.maxHits);
    return this.withCollections((workspace) =>
      workspace.query.search({ collection: name }, query, { ...options, limit }),
    );
  }

  read(name: string, id: string, offset = 0) {
    return this.withCollections((workspace) => workspace.query.read({ collection: name }, id, offset));
  }
}
