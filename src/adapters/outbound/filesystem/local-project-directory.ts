import { statSync, type Stats } from 'node:fs';
import { homedir } from 'node:os';
import { basename, parse, resolve } from 'node:path';
import type { ProjectDirectories } from '../../../application/ports/interfaces/projects.js';
import { InvalidProjectInput } from '../../../domain/projects/invalid-project-input.js';
import type { ProjectDirectory } from '../../../domain/projects/interfaces/catalog.js';

export class LocalProjectDirectory implements ProjectDirectories {
  resolve(input: string): ProjectDirectory {
    const root = resolve(input);
    if (root === resolve(homedir()))
      throw new InvalidProjectInput(
        `refusing to use your home directory (${root}) — pass an explicit project path`,
      );
    if (root === parse(root).root)
      throw new InvalidProjectInput(
        `refusing to use a filesystem root (${root}) — pass an explicit project path`,
      );
    let entry: Stats | undefined;
    try {
      entry = statSync(root, { throwIfNoEntry: false });
    } catch (error) {
      throw new InvalidProjectInput(error instanceof Error ? error.message : String(error), { cause: error });
    }
    if (!entry) throw new InvalidProjectInput('path does not exist: ' + root);
    if (!entry.isDirectory()) throw new InvalidProjectInput('not a directory: ' + root);
    return { root, name: basename(root) };
  }
}
