export interface DashboardServer {
  url: string;
  port: number;
  close(): Promise<void>;
}

export interface DashboardServerOptions {
  port?: number;
  /** When false, do not print the banner line. */
  banner?: boolean;
}
