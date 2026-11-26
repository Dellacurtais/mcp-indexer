import type { Command } from 'commander';

export async function report(work: () => Promise<unknown>) {
  const value = await work();
  console.log(JSON.stringify(value, null, 2));
  if (
    value &&
    typeof value === 'object' &&
    'errors' in value &&
    Array.isArray(value.errors) &&
    value.errors.length
  )
    process.exitCode = 1;
}

export function profileOptions(command: Command) {
  return command
    .option('--model <id>')
    .option('--revision <id>')
    .option('--dimensions <n>')
    .option('--protocol <kind>')
    .option('--endpoint <url>')
    .option('--key-env <name>')
    .option('--reranker <id>')
    .option('--rerank-endpoint <url>');
}
