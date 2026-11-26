import { randomUUID } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parse } from 'dotenv';
import lockfile from 'proper-lockfile';
import type { SettingsRepository } from '../../../application/ports/interfaces/provider-configuration.js';
import type { ConfigurationSnapshot } from '../../../domain/configuration/interfaces/settings.js';
import { PRIVATE_FILE_MODE, SETTINGS_LOCK } from './constants/dotenv.js';
import { editDotenv } from './utils/dotenv-document.js';
import { settingsPath } from './utils/settings-path.js';

export class DotenvSettingsFile implements SettingsRepository {
  constructor(
    private readonly path: string,
    private readonly inherited: Readonly<Record<string, string>>,
  ) {}

  read(): ConfigurationSnapshot {
    return this.snapshot(this.text());
  }

  async update(changes: Record<string, string>): Promise<ConfigurationSnapshot> {
    if (!Object.keys(changes).length) return this.read();
    mkdirSync(dirname(this.path), { recursive: true });
    const target = settingsPath(this.path);
    const release = await lockfile.lock(target, SETTINGS_LOCK);
    try {
      return this.commit(target, changes);
    } finally {
      await release();
    }
  }

  private commit(target: string, changes: Record<string, string>): ConfigurationSnapshot {
    const previous = this.text(target);
    const next = editDotenv(previous, changes);
    if (next !== previous) {
      const temp = target + '.' + randomUUID() + '.tmp';
      try {
        writeFileSync(temp, next, { encoding: 'utf8', flag: 'wx', mode: PRIVATE_FILE_MODE });
        const previousMode = statSync(target, { throwIfNoEntry: false })?.mode;
        if (previousMode !== undefined && process.platform !== 'win32') chmodSync(temp, previousMode);
        renameSync(temp, target);
      } finally {
        rmSync(temp, { force: true });
      }
    }
    return this.snapshot(next);
  }

  private snapshot(text: string): ConfigurationSnapshot {
    return { path: this.path, values: { ...this.inherited, ...parse(text) } };
  }

  private text(path = this.path): string {
    try {
      return readFileSync(path, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return '';
      throw error;
    }
  }
}
