import type { ConfigurationSnapshot } from '../../routes/interfaces/configuration.js';
import type { DashboardClient } from '../http/dashboard-client.js';
import type { DashboardPanel } from '../interfaces/dashboard-panel.js';
import { bindAction, byId, errorMessage, feedback } from '../utils/dom.js';
import { ApiCredentials } from './api-credentials.js';
import { ChatGptConnection } from './chatgpt-connection.js';
import { AwsCredentials } from './aws-credentials.js';
import { CONFIG_API } from './constants/providers.js';
import { CopilotConnection } from './copilot-connection.js';
import { ModelPicker } from './model-picker.js';

export class ConfigurationPanel implements DashboardPanel {
  private readonly models: ModelPicker;
  private readonly copilot: CopilotConnection;
  private readonly chatgpt: ChatGptConnection;
  private readonly keys: ApiCredentials;
  private readonly aws: AwsCredentials;
  private readonly budget = byId<HTMLInputElement>('budget');
  private readonly exec = byId<HTMLInputElement>('enable-exec');
  private readonly saveButton = byId<HTMLButtonElement>('btn-save-config');
  private revision = 0;

  constructor(private readonly http: DashboardClient) {
    this.copilot = new CopilotConnection(http, () => void this.models.refresh());
    this.chatgpt = new ChatGptConnection(http, () => void this.models.refresh());
    this.models = new ModelPicker(
      http,
      () => this.copilot.connected,
      () => this.chatgpt.connected,
    );
    this.keys = new ApiCredentials(http);
    this.aws = new AwsCredentials(http, () => this.models.bedrockModel());
    bindAction(
      this.saveButton,
      () => this.save(),
      (error) => feedback(byId('config-save-result'), '✗ ' + errorMessage(error), 'error'),
    );
  }

  async activate(): Promise<void> {
    const revision = ++this.revision;
    this.saveButton.disabled = true;
    void this.chatgpt.refresh();
    const [config] = await Promise.all([
      this.http.get<ConfigurationSnapshot>(CONFIG_API),
      this.copilot.refresh(),
    ]);
    if (revision !== this.revision) return;
    this.restore(config);
    this.saveButton.disabled = false;
    await this.models.refresh();
  }

  showError(error: unknown): void {
    feedback(byId('models-status'), 'Erro: ' + errorMessage(error), 'error');
  }

  private restore(config: ConfigurationSnapshot): void {
    byId('env-path').textContent = config.path;
    this.aws.restore(config.values);
    this.keys.restore(config.values);
    this.budget.value = config.values.MCP_INDEX_BUDGET ?? '';
    this.exec.checked = config.values.MCP_EXEC === '1';
    this.models.restore(config.values);
  }

  private async save(): Promise<void> {
    const revision = ++this.revision;
    const out = byId('config-save-result');
    feedback(out, 'salvando…');
    const config = await this.http.post<ConfigurationSnapshot>(CONFIG_API, {
      ...this.aws.settings(),
      ...this.keys.settings(),
      ...this.models.settings(),
      MCP_INDEX_BUDGET: this.budget.value,
      MCP_EXEC: this.exec.checked ? '1' : '',
    });
    if (revision !== this.revision) return;
    this.restore(config);
    feedback(out, 'Configuração salva. Reinicie o servidor MCP no editor para aplicar.', 'success');
    await this.models.refresh();
  }
}
