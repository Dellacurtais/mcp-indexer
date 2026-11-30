import type { CliServices } from '../interfaces/services.js';
import type { UiOpts } from './interfaces/ui.js';
export async function runUi(ui: CliServices['dashboard'], opts: UiOpts) {
  const server = await ui(opts);
  const close = () => {
    void server.close().finally(() => {
      process.removeListener('SIGINT', close);
      process.removeListener('SIGTERM', close);
    });
  };
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
}
