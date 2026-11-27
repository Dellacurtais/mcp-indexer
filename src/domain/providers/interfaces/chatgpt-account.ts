export type ChatGptStatus =
  | { status: 'connected'; plan?: string }
  | { status: 'disconnected'; message?: string }
  | { status: 'pending'; authorizationUrl: string }
  | { status: 'unavailable'; message: string };
