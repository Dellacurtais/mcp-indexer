export interface Collection {
  name: string;
}

export interface Source {
  uri: string;
  error?: string;
}

export interface CollectionStatus {
  sources: Source[];
  passages: number;
  active?: { id: number; expected: number };
  profile: { model: string };
}

export interface Hit {
  id: string;
  uri: string;
  heading: string;
  snippet: string;
  page?: number;
}
