export interface CreateWebhookData {
  projectId?: number;
  url: string;
  events: string[];
  secret?: string;
}
