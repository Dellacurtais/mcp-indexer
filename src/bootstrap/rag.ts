import type { ModelPort } from '../application/ports/interfaces/semantic-index.js';
import { ProfileModels } from '../adapters/outbound/models/profile-models.js';
import { LocalSourceReader } from '../adapters/outbound/sources/local-source.js';
import { WebSourceReader } from '../adapters/outbound/sources/web-source.js';
import type { CodeIndexDB } from '../adapters/outbound/sqlite/db.js';
import { SqliteDocumentRepository } from '../adapters/outbound/sqlite/document-repository.js';
import { SqliteGenerationStore } from '../adapters/outbound/sqlite/generation-store.js';
import { IndexCollection } from '../application/documentation/index-collection.js';
import { QueryCollection } from '../application/documentation/query-collection.js';
import { SemanticIndex } from '../application/retrieval/semantic-index.js';

import { RegisterSource } from '../application/documentation/register-source.js';
import { ConfigureProfile } from '../application/retrieval/configure-profile.js';
export class RagRuntime {
  readonly configure: ConfigureProfile['configure'];
  readonly add: RegisterSource['add'];
  readonly documents: SqliteDocumentRepository;
  readonly semantic: SemanticIndex;
  readonly ingest: IndexCollection;
  readonly query: QueryCollection;
  constructor(db: CodeIndexDB, models: ModelPort = new ProfileModels()) {
    this.documents = new SqliteDocumentRepository(db.raw());
    this.semantic = new SemanticIndex(new SqliteGenerationStore(db.raw()), models);
    this.ingest = new IndexCollection(
      this.documents,
      new LocalSourceReader(),
      new WebSourceReader(),
      this.semantic,
    );
    this.query = new QueryCollection(this.documents, this.semantic);
    const profiles = new ConfigureProfile(this.semantic.store);
    this.configure = profiles.configure.bind(profiles);
    const sources = new RegisterSource(this.documents);
    this.add = sources.add.bind(sources);
  }
}
