#!/usr/bin/env node
import { runCli } from '../adapters/inbound/cli/program.js';
import { createCliServices } from '../bootstrap/cli/services.js';

runCli(createCliServices(), process.argv, import.meta.url).catch((error) => {
  process.stderr.write(
    `[code-context] fatal: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  process.exitCode = 1;
});
