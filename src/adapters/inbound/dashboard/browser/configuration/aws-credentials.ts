import type { ModelOption } from '../../interfaces/models-discovery.js';
import type { DashboardClient } from '../http/dashboard-client.js';
import { bindAction, byId, errorMessage, feedback } from '../utils/dom.js';
import { AWS_TEST_API } from './constants/providers.js';
import type { AwsTestResult } from './interfaces/providers.js';

export class AwsCredentials {
  private readonly region = byId<HTMLInputElement>('aws-region');
  private readonly access = byId<HTMLInputElement>('aws-access-key-id');
  private readonly secret = byId<HTMLInputElement>('aws-secret-access-key');
  private readonly token = byId<HTMLInputElement>('aws-session-token');
  private secretEdited = false;
  private tokenEdited = false;

  constructor(
    private readonly http: DashboardClient,
    private readonly model: () => ModelOption | undefined,
  ) {
    this.secret.addEventListener('input', () => {
      this.secretEdited = true;
    });
    this.token.addEventListener('input', () => {
      this.tokenEdited = true;
    });
    const toggle = byId('btn-toggle-secret');
    toggle.addEventListener('click', () => {
      this.secret.type = this.secret.type === 'password' ? 'text' : 'password';
      toggle.textContent = this.secret.type === 'text' ? 'ocultar' : 'mostrar';
    });
    bindAction(
      byId('btn-test-aws'),
      () => this.test(),
      (error) => feedback(byId('aws-test-result'), '✗ ' + errorMessage(error), 'error'),
    );
  }

  restore(values: Record<string, string>): void {
    this.region.value = values.AWS_REGION ?? '';
    this.access.value = values.AWS_ACCESS_KEY_ID ?? '';
    this.secret.value = '';
    this.token.value = '';
    this.secret.placeholder = values.AWS_SECRET_ACCESS_KEY ? '•••••••• (já salvo)' : '••••••••';
    this.token.placeholder = values.AWS_SESSION_TOKEN ? '(já salvo)' : '';
    this.secretEdited = false;
    this.tokenEdited = false;
  }

  settings(): Record<string, string> {
    return {
      AWS_REGION: this.region.value.trim(),
      AWS_ACCESS_KEY_ID: this.access.value.trim(),
      ...(this.secretEdited || this.secret.value ? { AWS_SECRET_ACCESS_KEY: this.secret.value } : {}),
      ...(this.tokenEdited || this.token.value ? { AWS_SESSION_TOKEN: this.token.value } : {}),
    };
  }

  private async test(): Promise<void> {
    const out = byId('aws-test-result');
    feedback(out, 'testando…');
    const model = this.model();
    const result = await this.http.post<AwsTestResult>(AWS_TEST_API, {
      region: this.region.value.trim() || undefined,
      accessKeyId: this.access.value.trim() || undefined,
      secretAccessKey: this.secret.value || undefined,
      sessionToken: this.token.value || undefined,
      model: model?.resolvedId,
      inference: model?.needsInference,
    });
    if (!result.ok) {
      feedback(out, '✗ ' + result.stage + ': ' + result.error, 'error');
      return;
    }
    const details = ['✔ OK — ' + result.stage];
    if (result.modelsFound != null) details.push(result.modelsFound + ' modelo(s)');
    if (result.modelId) details.push('converse: ' + result.modelId);
    feedback(out, details.join(' · '), 'success');
  }
}
