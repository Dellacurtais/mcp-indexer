import { Command } from 'commander';
import type { CliServices } from './interfaces/services.js';
import { report, profileOptions } from './utils/documentation-command.js';

export function registerDocs(program: Command, services: CliServices) {
  const collections = services.collections;
  const docs = program.command('docs').description('Manage and search documentation collections');
  docs.command('list').action(() => report(() => collections.list()));
  docs
    .command('add <collection> <source>')
    .option('--depth <n>', 'site link depth', '2')
    .option('--pages <n>', 'maximum pages', '100')
    .action((name, source, options) =>
      report(() => collections.add(name, source, +options.depth, +options.pages)),
    );
  for (const command of ['link', 'unlink']) {
    docs.command(command + ' <collection> <project>').action((name, path) =>
      report(async () => ({
        collection: name,
        ...(await collections.link(name, path, command === 'link')),
      })),
    );
  }
  docs
    .command('index <collection>')
    .option('--no-embeddings')
    .action((name, options) => report(() => collections.index(name, options.embeddings)));
  docs.command('status <collection>').action((name) =>
    report(async () => {
      const { sources, passages, active, profile } = await collections.status(name);
      return { collection: name, sources, passages, generation: active, profile };
    }),
  );
  docs
    .command('search <collection> <query>')
    .option('--mode <mode>', 'retrieval mode', 'hybrid')
    .option('--limit <n>', 'maximum hits', '5')
    .action((name, query, options) =>
      report(() => collections.search(name, query, { mode: options.mode, limit: +options.limit })),
    );
  profileOptions(docs.command('profile <collection> <profile>')).action((name, profile, options) =>
    report(() => collections.configure(name, profile, options)),
  );
  profileOptions(program.command('profile <project> <profile>')).action((root, profile, options) =>
    report(() => services.configureProject(root, profile, options)),
  );
  profileOptions(
    program
      .command('probe <profile>')
      .description('Test embeddings and optional reranking with two sample passages'),
  ).action((profile, options) => report(() => services.probeModels(profile, options)));
}
