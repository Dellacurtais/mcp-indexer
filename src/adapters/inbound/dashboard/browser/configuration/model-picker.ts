import type { ModelCatalog, ModelOption } from '../../routes/interfaces/configuration.js';
import type { DashboardClient } from '../http/dashboard-client.js';
import { byId, errorMessage, feedback } from '../utils/dom.js';
import {
  API_CATALOG_ROOT,
  API_PROVIDER_IDS,
  BEDROCK_MODELS_API,
  CHATGPT_API,
  COPILOT_API,
  CUSTOM_MODEL_PROVIDERS,
} from './constants/providers.js';
import type { ModelChoice } from './interfaces/providers.js';
import { fillModelInput, hideModelInput } from './utils/provider-model-input.js';
import { modelCard } from './utils/model-card.js';

export class ModelPicker {
  private readonly enrichProvider = byId<HTMLSelectElement>('enrich-provider');
  private readonly explorerProvider = byId<HTMLSelectElement>('explorer-provider');
  private readonly explorerSelect = byId<HTMLSelectElement>('explorer-model');
  private readonly grid = byId('models-grid');
  private readonly enrichInput = byId<HTMLInputElement>('enrich-model-id');
  private readonly explorerInput = byId<HTMLInputElement>('explorer-model-id');
  private readonly status = byId('models-status');
  private enrich: ModelChoice = { id: '', inference: false };
  private explorer: ModelChoice = { id: '', inference: false };
  private explorerOptions: ModelOption[] = [];
  private enrichOptions: ModelOption[] = [];
  private revision = 0;

  constructor(
    private readonly http: DashboardClient,
    private readonly connected: () => boolean,
    private readonly chatgptConnected: () => boolean,
  ) {
    this.enrichProvider.addEventListener('change', () => {
      this.enrich = { id: '', inference: false };
      if (!this.explorerProvider.value) this.explorer = { id: '', inference: false };
      void this.refresh();
    });
    this.explorerProvider.addEventListener('change', () => {
      this.explorer = { id: '', inference: false };
      void this.refresh();
    });
    this.explorerSelect.addEventListener('change', () => {
      const selected = this.explorerOptions.find((model) => model.id === this.explorerSelect.value);
      this.explorer = { id: selected?.id ?? '', inference: selected?.needsInference ?? false };
    });
    this.enrichInput.addEventListener('input', () => {
      this.enrich = { id: this.enrichInput.value.trim(), inference: false };
    });
    this.explorerInput.addEventListener('input', () => {
      this.explorer = { id: this.explorerInput.value.trim(), inference: false };
    });
    byId('btn-refresh-models').addEventListener('click', () => void this.refresh());
  }

  restore(values: Record<string, string>): void {
    this.enrichProvider.value = (values.CODE_CONTEXT_ANALYSIS ?? '').toLowerCase();
    this.enrich = {
      id: values.CODE_CONTEXT_ANALYSIS_MODEL ?? '',
      inference: values.CODE_CONTEXT_ANALYSIS_INFERENCE === '1',
    };
    this.explorerProvider.value = (values.CODE_CONTEXT_EXPLORER_PROVIDER ?? '').toLowerCase();
    this.explorer = {
      id: values.CODE_CONTEXT_EXPLORER_MODEL ?? '',
      inference: values.CODE_CONTEXT_EXPLORER_INFERENCE === '1',
    };
  }

  settings(): Record<string, string> {
    return {
      CODE_CONTEXT_ANALYSIS: this.enrichProvider.value,
      CODE_CONTEXT_ANALYSIS_MODEL: this.enrich.id,
      CODE_CONTEXT_ANALYSIS_INFERENCE: this.enrich.inference ? '1' : '',
      CODE_CONTEXT_EXPLORER_PROVIDER: this.explorerProvider.value,
      CODE_CONTEXT_EXPLORER_MODEL: this.explorer.id,
      CODE_CONTEXT_EXPLORER_INFERENCE: this.explorer.inference ? '1' : '',
    };
  }

  bedrockModel(): ModelOption | undefined {
    if (this.enrichProvider.value === 'bedrock')
      return this.enrichOptions.find((model) => model.id === this.enrich.id);
  }

  async refresh(): Promise<void> {
    const revision = ++this.revision;
    const enrich = this.enrichProvider.value;
    const explorer = this.explorerProvider.value || enrich;
    this.enrichOptions = [];
    this.explorerOptions = [];
    this.grid.replaceChildren();
    this.explorerSelect.replaceChildren(new Option('—', ''));
    this.explorerSelect.disabled = true;
    byId('explorer-model-select-field').classList.toggle('hidden', CUSTOM_MODEL_PROVIDERS.has(explorer));
    if (CUSTOM_MODEL_PROVIDERS.has(enrich)) fillModelInput(this.enrichInput, enrich, [], this.enrich.id);
    else hideModelInput(this.enrichInput);
    if (CUSTOM_MODEL_PROVIDERS.has(explorer))
      fillModelInput(this.explorerInput, explorer, [], this.explorer.id);
    else hideModelInput(this.explorerInput);
    feedback(this.status, 'Carregando modelos…');
    const catalogs = new Map<string, ModelCatalog>();
    await Promise.all(
      [...new Set([enrich, explorer])].map(async (provider) => {
        const url = this.catalogUrl(provider);
        if (!url) return;
        try {
          catalogs.set(provider, await this.http.get<ModelCatalog>(url));
        } catch (error) {
          catalogs.set(provider, { models: [], error: errorMessage(error) });
        }
      }),
    );
    if (revision !== this.revision) return;
    this.renderEnrichment(enrich, catalogs.get(enrich));
    this.renderExplorer(explorer, catalogs.get(explorer));
  }

  private catalogUrl(provider: string): string | undefined {
    if (provider === 'bedrock') return BEDROCK_MODELS_API;
    if (provider === 'copilot' && this.connected()) return COPILOT_API + '/models';
    if (provider === 'chatgpt' && this.chatgptConnected()) return CHATGPT_API + '/models';
    if (API_PROVIDER_IDS.has(provider)) return API_CATALOG_ROOT + provider + '/models';
  }

  private renderEnrichment(provider: string, catalog?: ModelCatalog): void {
    if (CUSTOM_MODEL_PROVIDERS.has(provider)) {
      fillModelInput(this.enrichInput, provider, catalog?.models ?? [], this.enrich.id);
      const unavailable =
        catalog?.error ??
        (provider === 'chatgpt' && !this.chatgptConnected()
          ? 'Conecte sua conta ChatGPT para listar os modelos.'
          : undefined);
      feedback(
        this.status,
        unavailable ?? 'Escolha um modelo ou digite o ID.',
        unavailable ? 'error' : undefined,
      );
      return;
    }
    if (!catalog) {
      feedback(
        this.status,
        provider === 'copilot'
          ? 'Conecte o Copilot acima para listar os modelos.'
          : provider === 'mock'
            ? 'Mock: sem modelo, sem custo.'
            : 'Enriquecimento desligado.',
      );
      return;
    }
    if (catalog.error) {
      const saved = this.enrich.id ? 'Modelo salvo: ' + this.enrich.id : '';
      feedback(this.status, [catalog.error, catalog.hint, saved].filter(Boolean).join(' — '), 'error');
      return;
    }
    this.enrichOptions = catalog.models;
    const selected = catalog.models.find((model) => model.id === this.enrich.id);
    if (selected) this.enrich.inference = selected.needsInference;
    const region = catalog.region ? ' na região ' + catalog.region : '';
    feedback(
      this.status,
      catalog.models.length
        ? catalog.models.length + ' modelo(s)' + region + '. Clique para selecionar.'
        : 'Nenhum modelo encontrado.',
    );
    for (const model of catalog.models) {
      const card = modelCard(model);
      card.addEventListener('click', () => {
        this.enrich = { id: model.id, inference: model.needsInference };
        this.highlightSelection();
      });
      this.grid.append(card);
    }
    this.highlightSelection();
  }

  private highlightSelection(): void {
    for (const card of this.grid.querySelectorAll<HTMLButtonElement>('.model-card')) {
      const selected = card.dataset.id === this.enrich.id;
      card.classList.toggle('selected', selected);
      card.setAttribute('aria-pressed', String(selected));
    }
  }

  private renderExplorer(provider: string, catalog?: ModelCatalog): void {
    if (CUSTOM_MODEL_PROVIDERS.has(provider)) {
      fillModelInput(this.explorerInput, provider, catalog?.models ?? [], this.explorer.id);
      if (!this.explorerProvider.value && this.enrich.id) this.explorerInput.placeholder = this.enrich.id;
      feedback(byId('explorer-model-status'), catalog?.error ?? '');
      return;
    }
    feedback(byId('explorer-model-status'), '');
    this.explorerOptions = catalog?.models ?? [];
    if (!this.explorerOptions.length) {
      const reason =
        catalog?.error ?? (provider === 'copilot' && !this.connected() ? 'conecte o Copilot' : '—');
      this.explorerSelect.replaceChildren(new Option(reason, ''));
    }
    this.explorerSelect.append(...this.explorerOptions.map((model) => new Option(model.label, model.id)));
    const selected = this.explorerOptions.find((model) => model.id === this.explorer.id);
    if (selected) this.explorer.inference = selected.needsInference;
    else if (this.explorer.id)
      this.explorerSelect.append(new Option(this.explorer.id + ' (salvo)', this.explorer.id));
    this.explorerSelect.value = this.explorer.id;
    this.explorerSelect.disabled = !this.explorerOptions.length && !this.explorer.id;
  }
}
