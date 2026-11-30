import type { PackageVersion } from '../../../../application/ports/interfaces/build-info.js';
export function printVersion({ version, stamp, entry }: PackageVersion) {
  const revision = stamp?.revision
    ? ' (' + [stamp.branch, stamp.revision + (stamp.dirty ? '-dirty' : '')].filter(Boolean).join(' ') + ')'
    : '';
  process.stdout.write('code-context ' + version + revision + '\n');
  if (stamp) process.stdout.write('  built: ' + stamp.built + '\n');
  process.stdout.write('  dist:  ' + entry + '\n');
}
