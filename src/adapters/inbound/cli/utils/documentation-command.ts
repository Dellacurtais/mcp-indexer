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
    .option('--protocol <kind>', 'plain text, e5 text prefixes, or input-type (query/passage request field)')
    .option('--base-url <url>', 'API base URL for compatible embeddings and rerank routes')
    .option('--endpoint <url>')
    .option('--key-env <name>')
    .option('--use-codestudio', 'use the enabled OpenRouter connection from the local CodeStudio catalog')
    .option('--reranker <id>')
    .option('--rerank-endpoint <url>')
    .option('--rerank-key-env <name>', 'credential variable for a separate reranking provider');
}
