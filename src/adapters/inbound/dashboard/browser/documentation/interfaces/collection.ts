export interface CollectionStatus {
  sources: { uri: string; error: string | null }[];
  passages: number;
  active?: { expected: number } | null;
  profile: { model: string };
}

export interface PassagePage {
  content: string;
  next_offset: number | null;
}
