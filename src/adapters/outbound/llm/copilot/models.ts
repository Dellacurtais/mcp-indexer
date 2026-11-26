import type { ProviderStore } from '../../sqlite/provider-store.js';
import type { CopilotModel, RawModel } from './interfaces/models.js';
import { copilotHeaders, getStoredCopilotEndpoints, refreshIfExpired } from './oauth.js';

export async function listCopilotModels(
  store: ProviderStore,
  providerId = 'copilot',
): Promise<CopilotModel[]> {
  const token = await refreshIfExpired(store, providerId);
  if (!token) return [];
  const base = getStoredCopilotEndpoints(store, providerId) ?? 'https://api.githubcopilot.com';
  const r = await fetch(`${base}/models`, { headers: copilotHeaders(token) });
  if (!r.ok) throw new Error(`Copilot models request failed: HTTP ${r.status} ${await r.text()}`);
  const data = (await r.json()) as { data?: RawModel[] };
  const list = Array.isArray(data.data) ? data.data : [];
  const seen = new Set<string>();
  const out: CopilotModel[] = [];
  for (const m of list) {
    const id = m.id;
    if (!id || seen.has(id)) continue;
    const type = m.capabilities?.type;
    if (type && type !== 'chat') continue; // drop embeddings / non-chat
    if (m.policy?.state && m.policy.state !== 'enabled') continue; // drop disabled/needs-enabling
    seen.add(id);
    out.push({ id, name: m.name ?? id });
  }
  return out;
}
export type { CopilotModel } from './interfaces/models.js';
