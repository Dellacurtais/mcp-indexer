import { DEFAULT_COPILOT_API, TOKEN_REFRESH_MARGIN_MS } from '../../domain/providers/constants/copilot.js';
import type {
  CopilotAccess as ApiAccess,
  CopilotCredential,
} from '../../domain/providers/interfaces/copilot.js';
import type {
  CopilotAccessProvider,
  CopilotAccountRepository,
  CopilotAuthorization,
} from '../ports/interfaces/copilot.js';

export class CopilotAccess implements CopilotAccessProvider {
  constructor(
    private readonly accounts: CopilotAccountRepository,
    private readonly github: Pick<CopilotAuthorization, 'exchange'>,
    private readonly now: () => number = Date.now,
  ) {}

  async current(): Promise<ApiAccess | null> {
    const stored = this.accounts.credential();
    if (!stored?.refresh_token) return null;
    if (this.fresh(stored)) return this.access(stored);
    const renewed = await this.github.exchange(stored.refresh_token);
    const credential = {
      ...stored,
      access_token: renewed.token,
      expires_at: renewed.expires_at,
      extra: { ...stored.extra, ...renewed.extra },
    };
    if (this.accounts.replace(stored, credential)) return this.access(credential);
    // A simultaneous refresh, account switch or logout won the transaction.
    const latest = this.accounts.credential();
    return latest && this.fresh(latest) ? this.access(latest) : null;
  }

  private fresh(credential: CopilotCredential): boolean {
    return !!credential.access_token && (credential.expires_at ?? 0) - this.now() > TOKEN_REFRESH_MARGIN_MS;
  }

  private access(credential: CopilotCredential): ApiAccess {
    const endpoints = credential.extra.endpoints;
    const baseURL =
      endpoints && typeof endpoints === 'object' && 'api' in endpoints ? endpoints.api : undefined;
    return {
      token: credential.access_token,
      baseURL: typeof baseURL === 'string' && baseURL ? baseURL : DEFAULT_COPILOT_API,
    };
  }
}
