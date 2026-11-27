export interface CodexAccountResponse {
  account?: { type: string; planType?: string | null } | null;
}

export interface CodexLoginResponse {
  type: string;
  loginId: string;
  authUrl: string;
}

export interface CodexLoginComplete {
  loginId: string | null;
  success: boolean;
}

export interface CodexModelList {
  data: { model: string; displayName: string; inputModalities?: string[] }[];
  nextCursor: string | null;
}

export interface CodexTurnState {
  threadId: string;
  turn: { id: string; status: string };
}

export interface CodexItemCompleted {
  threadId: string;
  turnId: string;
  item: { type: string; text?: string; phase?: string };
}
