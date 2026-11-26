import { setTimeout as wait } from 'node:timers/promises';
import type { CopilotDeviceFlow } from '../../../../application/ports/interfaces/copilot.js';
import { createCopilotServices } from '../../../../bootstrap/provider-services.js';
import { log } from '../../../../bootstrap/workspace.js';
import { MILLISECONDS_PER_SECOND } from '../../../../domain/providers/constants/copilot.js';

export async function runLogin(provider: string): Promise<void> {
  if (provider.toLowerCase() !== 'copilot') {
    log('unknown provider "' + provider + '" — only "copilot" is supported.');
    process.exitCode = 1;
    return;
  }
  await runLoginCopilot();
}

export async function runLoginCopilot(
  login: CopilotDeviceFlow = createCopilotServices().login,
): Promise<void> {
  const started = await login.start();
  if ('error' in started) {
    log('login failed: ' + started.error);
    process.exitCode = 1;
    return;
  }
  process.stdout.write(
    '\n  1. Open:  ' +
      started.verification_uri +
      '\n  2. Enter code:  ' +
      started.user_code +
      '\n  (waiting for authorization…)\n',
  );
  let seconds = Math.max(1, started.interval);
  for (;;) {
    await wait(seconds * MILLISECONDS_PER_SECOND);
    const result = await login.poll(started.loginId);
    if (result.status === 'pending') {
      seconds = Math.max(seconds, result.interval ?? seconds);
      continue;
    }
    if (result.status === 'connected') {
      log(
        '✓ Copilot connected. Try:  code-context enrich <root> --kind copilot   (or set it in the dashboard)',
      );
      return;
    }
    log(
      result.status === 'error'
        ? 'login failed: ' + result.error
        : 'device code expired — run `code-context login copilot` again.',
    );
    process.exitCode = 1;
    return;
  }
}
