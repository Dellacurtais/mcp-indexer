import type { CopilotModelDirectory } from '../../../../application/ports/interfaces/copilot.js';
import { COPILOT_PROVIDER_NAME } from '../../../../domain/providers/constants/copilot.js';
import type { CopilotAccess } from '../../../../domain/providers/interfaces/copilot.js';
import type { ModelOption } from '../../../../domain/providers/interfaces/models.js';
import type { RawModel } from './interfaces/models.js';
import { copilotHeaders } from './utils/headers.js';

export class GithubCopilotModels implements CopilotModelDirectory {
  constructor(private readonly http: typeof fetch = fetch) {}

  async list({ token, baseURL }: CopilotAccess): Promise<ModelOption[]> {
    const response = await this.http(baseURL.replace(/\/$/, '') + '/models', {
      headers: copilotHeaders(token),
    });
    if (!response.ok) throw new Error('Copilot models request failed: HTTP ' + response.status);
    const data: { data?: RawModel[] } = await response.json();
    const models = new Map<string, ModelOption>();
    for (const model of Array.isArray(data.data) ? data.data : []) {
      if (!model.id || models.has(model.id)) continue;
      if (model.capabilities?.type && model.capabilities.type !== 'chat') continue;
      if (model.policy?.state && model.policy.state !== 'enabled') continue;
      models.set(model.id, {
        id: model.id,
        label: model.name ?? model.id,
        provider: COPILOT_PROVIDER_NAME,
        needsInference: false,
        resolvedId: model.id,
        supportsStream: true,
        price: { inPerMTok: 0, outPerMTok: 0 },
      });
    }
    return [...models.values()];
  }
}
