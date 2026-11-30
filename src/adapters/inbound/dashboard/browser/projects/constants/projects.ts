export const PROJECTS_API = '/api/projects';
export const INDEX_PHASES: Readonly<Record<string, string>> = {
  structural: 'Lendo a estrutura',
  scanning: 'Listando arquivos',
  indexing: 'Indexando arquivos',
  embedding: 'Gerando vetores',
  embeddings: 'Gerando vetores',
  done: 'Concluída',
  failed: 'Falhou',
};
