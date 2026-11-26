import { JSON_HEADERS } from './constants/headers.js';
import { DashboardHttpError } from './dashboard-http-error.js';

export class DashboardClient {
  get<T>(path: string): Promise<T> {
    return this.request(path, { method: 'GET' });
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request(
      path,
      body === undefined
        ? { method: 'POST' }
        : { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body) },
    );
  }

  private async request<T>(path: string, options: RequestInit): Promise<T> {
    const response = await fetch(path, options);
    if (!response.ok) {
      const problem = await response.json().catch(() => null);
      throw new DashboardHttpError(
        response.status,
        problem?.error || response.statusText || String(response.status),
      );
    }
    return response.json() as Promise<T>;
  }
}
