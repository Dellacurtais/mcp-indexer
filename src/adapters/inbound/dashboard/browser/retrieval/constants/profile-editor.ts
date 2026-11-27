export const REMOTE_EMBEDDINGS = {
  openai: {
    endpoint: 'https://api.openai.com/v1/embeddings',
    key: 'OPENAI_API_KEY',
    model: 'text-embedding-3-small',
    revision: 'v1',
    dimensions: 1536,
    protocol: 'plain',
  },
  openrouter: {
    endpoint: 'https://openrouter.ai/api/v1/embeddings',
    key: 'OPENROUTER_API_KEY',
    model: 'nvidia/nemotron-3.5-embed-1b:free',
    revision: '20261021',
    dimensions: 2048,
    protocol: 'input-type',
  },
} as const;
export const OPENROUTER_RERANK_URL = 'https://openrouter.ai/api/v1/rerank';
