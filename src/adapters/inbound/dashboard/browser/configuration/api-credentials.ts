import type { ModelCatalog } from '../../routes/interfaces/configuration.js';
import type { DashboardClient } from '../http/dashboard-client.js';
import { bindAction, byId, errorMessage, feedback } from '../utils/dom.js';
import { API_CREDENTIAL_FIELDS, API_CATALOG_ROOT } from './constants/providers.js';

export class ApiCredentials {
  private readonly removals = new Set<string>();

  constructor(private readonly http: DashboardClient) {
    for (const { provider, key } of API_CREDENTIAL_FIELDS) {
      const input = byId<HTMLInputElement>(provider + '-api-key');
      input.addEventListener('input', () => this.removals.delete(key));
      const status = byId(provider + '-key-status');
      const remove = byId<HTMLButtonElement>(provider + '-key-remove');
      remove.addEventListener('click', () => {
        input.value = '';
        input.placeholder = 'Remover ao salvar';
        remove.disabled = true;
        this.removals.add(key);
        feedback(status, 'Salve a configuração para remover a chave.');
      });
      bindAction(
        byId(provider + '-key-test'),
        async () => {
          if (input.value.trim() || this.removals.has(key)) throw Error('Salve a configuração primeiro.');
          feedback(status, 'Verificando…');
          const catalog = await this.http.get<ModelCatalog>(API_CATALOG_ROOT + provider + '/models');
          if (catalog.error) throw Error(catalog.error);
          feedback(status, 'Conexão verificada.', 'success');
        },
        (error) => feedback(status, errorMessage(error), 'error'),
      );
    }
  }

  restore(values: Record<string, string>): void {
    this.removals.clear();
    for (const { provider, key } of API_CREDENTIAL_FIELDS) {
      const input = byId<HTMLInputElement>(provider + '-api-key');
      const configured = Boolean(values[key]);
      input.value = '';
      input.placeholder = configured ? 'Chave configurada' : 'Cole a chave da API';
      byId<HTMLButtonElement>(provider + '-key-remove').disabled = !configured;
      feedback(byId(provider + '-key-status'), '');
    }
  }

  settings(): Record<string, string> {
    const changes: Record<string, string> = {};
    for (const { provider, key } of API_CREDENTIAL_FIELDS) {
      const value = byId<HTMLInputElement>(provider + '-api-key').value.trim();
      if (value) changes[key] = value;
      else if (this.removals.has(key)) changes[key] = '';
    }
    return changes;
  }
}
