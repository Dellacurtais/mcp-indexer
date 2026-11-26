export type DocScope = { projectId: number } | { collection: string };

export interface Collection {
  id: number;
  name: string;
}

export interface Source {
  id: number;
  collection_id: number;
  uri: string;
  kind: 'local' | 'web';
  depth: number;
  pages: number;
  ticket: number;
  error: string | null;
}

export interface Page {
  uri: string;
  title: string;
  markdown: string;
  page?: number;
}

export interface Passage {
  id: string;
  source_id: number;
  collection_id: number;
  uri: string;
  title: string;
  heading: string;
  anchor: string;
  page: number | null;
  ordinal: number;
  content: string;
  hash: string;
}

export interface DocHit extends Omit<Passage, 'content'> {
  snippet: string;
  collection: string;
}

export interface DocSearchResult {
  hits: DocHit[];
  diagnostics: {
    requested: string;
    lexical: number;
    vector: number;
    generations: number[];
    degraded: string[];
  };
}
