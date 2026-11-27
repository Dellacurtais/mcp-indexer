import Database from 'better-sqlite3';
import { OPENROUTER_BASE_URL } from '../../../domain/retrieval/constants/openrouter.js';
import { CODESTUDIO_CATALOG } from './constants/codestudio-openrouter.js';
import type { CodeStudioOpenRouterRow } from './interfaces/codestudio-openrouter.js';

export class CodeStudioOpenRouterConnection {
  constructor(private readonly catalog = CODESTUDIO_CATALOG) {}

  credentialFor(endpoint: string): string {
    if (endpoint !== OPENROUTER_BASE_URL + '/embeddings' && endpoint !== OPENROUTER_BASE_URL + '/rerank')
      throw Error('The CodeStudio connection requires an official OpenRouter retrieval endpoint');
    const db = new Database(this.catalog, { readonly: true, fileMustExist: true });
    try {
      const provider = db
        .prepare("SELECT api_key, base_url FROM provider_configs WHERE id = 'openrouter' AND enabled = 1")
        .get() as CodeStudioOpenRouterRow | undefined;
      if (
        !provider?.api_key ||
        (provider.base_url && provider.base_url.replace(/\/+$/, '') !== OPENROUTER_BASE_URL)
      )
        throw Error('CodeStudio needs an enabled OpenRouter connection at its official API URL');
      return provider.api_key;
    } finally {
      db.close();
    }
  }
}
