import type { CopilotAccountRepository } from '../../../application/ports/interfaces/copilot.js';
import { COPILOT_PROVIDER_ID, COPILOT_PROVIDER_NAME } from '../../../domain/providers/constants/copilot.js';
import type { CopilotCredential, CopilotStatus } from '../../../domain/providers/interfaces/copilot.js';
import type { WithProviderStore } from './interfaces/copilot-account.js';

export class SqliteCopilotAccount implements CopilotAccountRepository {
  constructor(
    private readonly withStore: WithProviderStore,
    private readonly id = COPILOT_PROVIDER_ID,
  ) {}

  status(): CopilotStatus {
    return this.withStore((store) => {
      const token = store.getOAuth(this.id);
      const profile = store.getProvider(this.id)?.extra.login;
      const login = typeof profile === 'string' ? profile : token?.extra.login;
      return { connected: !!token, login: typeof login === 'string' ? login : null };
    });
  }

  credential(): CopilotCredential | null {
    return this.withStore((store) => store.getOAuth(this.id));
  }

  connect(credential: CopilotCredential, login: string | null): void {
    this.withStore((store) =>
      store.transaction(() => {
        const previous = store.getProvider(this.id);
        store.upsertProvider({
          id: this.id,
          base_url: previous?.base_url,
          api_key: previous?.api_key,
          name: COPILOT_PROVIDER_NAME,
          kind: 'copilot',
          auth_mode: 'oauth',
          enabled: true,
          use_for_general: true,
          extra: { ...previous?.extra, login },
        });
        store.setOAuth({ ...credential, provider_id: this.id });
      }),
    );
  }

  replace(expected: CopilotCredential, updated: CopilotCredential): boolean {
    return this.withStore((store) =>
      store.transaction(() => {
        const current = store.getOAuth(this.id);
        if (
          !current ||
          current.refresh_token !== expected.refresh_token ||
          current.access_token !== expected.access_token ||
          current.expires_at !== expected.expires_at
        )
          return false;
        store.setOAuth({ ...updated, provider_id: this.id });
        return true;
      }),
    );
  }

  disconnect(): void {
    this.withStore((store) =>
      store.transaction(() => {
        const previous = store.getProvider(this.id);
        store.deleteOAuth(this.id);
        if (previous)
          store.upsertProvider({
            id: this.id,
            name: previous.name,
            kind: previous.kind,
            auth_mode: previous.auth_mode,
            base_url: previous.base_url,
            api_key: previous.api_key,
            enabled: false,
          });
      }),
    );
  }
}
