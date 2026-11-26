import { globIterate } from 'glob';
import { readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ScannedFile, ScanResult, ScanStats } from '../../../domain/code/interfaces/index.js';
import type { CodeIndexDB } from '../sqlite/db.js';
import { SCAN_STEP } from './constants/scanner.js';
import { countLines, hashContent } from './content-hash.js';
import type { ScanOptions } from './interfaces/scanner.js';
import { applyGraphPromotion, classifyPath, isHardExcluded, type FileIndexTier } from './mapper.js';
import { buildScannerIgnore, GLOB_PRUNE_DIRS, type ScannerIgnore } from './scanner-ignore.js';
import { yieldToEventLoop } from './utils/scanner.js';

export class FileScanner {
  private rootPath: string;
  private ig: ScannerIgnore;
  private maxFileSizeBytes: number;

  constructor(rootPath: string, ignorePatterns: string[] = [], maxFileSizeKB: number = 200) {
    this.rootPath = resolve(rootPath);
    this.maxFileSizeBytes = maxFileSizeKB * 1024;
    this.ig = buildScannerIgnore(this.rootPath, ignorePatterns, isHardExcluded);
  }

  async scan(db: CodeIndexDB, projectId: number, opts: ScanOptions = {}): Promise<ScanResult> {
    const validFiles: string[] = [];
    let ignoredCount = 0;
    for await (const rawRelPath of globIterate('**/*', {
      cwd: this.rootPath,
      nodir: true,
      dot: false,
      absolute: false,
      // Prune hard-safe dirs in the walk itself — they were 100% filtered
      // out afterwards anyway; this skips listing them at all.
      ignore: GLOB_PRUNE_DIRS.map((d) => `**/${d}/**`),
    })) {
      const relPath = String(rawRelPath).replace(/\\/g, '/');
      if (this.ig.ignores(relPath)) {
        ignoredCount++;
        continue;
      }
      validFiles.push(relPath);
      // Discovery liveness — total unknown (0) until the walk finishes. The
      // for-await already yields to the loop on each async tick.
      if (validFiles.length % SCAN_STEP === 0) opts.onScanProgress?.(validFiles.length, 0);
      if (opts.maxFiles && validFiles.length > opts.maxFiles) {
        return {
          toIndex: [],
          unchanged: [],
          toRemove: [],
          totalFiles: validFiles.length,
          aborted: 'too_large',
          stats: { statOnly: 0, hashed: 0, skippedTooLarge: 0, ignored: ignoredCount },
        };
      }
    }

    // Slim metadata (4 columns), not full rows with summaries/concepts.
    const existingMeta = new Map(db.listFileScanMeta(projectId).map((m) => [m.path, m]));
    // In-degree from prior indexing — drives mapper promotion. Empty on
    // first run; refined on every subsequent reindex.
    const indegrees = db.getFileIndegrees(projectId);
    const paranoid = process.env.MCP_SCAN_PARANOID === '1';

    const toIndex: ScannedFile[] = [];
    const unchanged: string[] = [];
    const stats: ScanStats = { statOnly: 0, hashed: 0, skippedTooLarge: 0, ignored: ignoredCount };

    let processed = 0;
    for (const relPath of validFiles) {
      // Cooperative yield: this loop is fully synchronous (statSync/readFileSync)
      // and, in the in-process fallback, runs on the Electron MAIN thread — a
      // large project would block it solid (frozen UI that "never recovers").
      // Yielding every SCAN_STEP files keeps IPC alive; the worker path pays a
      // negligible cost. Doubles as the throttled "scanning" progress emit.
      if (processed > 0 && processed % SCAN_STEP === 0) {
        opts.onScanProgress?.(processed, validFiles.length);
        await yieldToEventLoop();
      }
      processed++;

      const absPath = join(this.rootPath, relPath);
      const normalizedPath = relPath.replace(/\\/g, '/');

      let st: ReturnType<typeof statSync>;
      try {
        st = statSync(absPath, { throwIfNoEntry: false });
      } catch {
        continue; // EACCES/EPERM on a stray path (e.g. a system socket) — skip, don't abort the scan
      }
      if (!st?.isFile()) continue;
      if (st.size > this.maxFileSizeBytes) {
        stats.skippedTooLarge++;
        continue;
      }

      const meta = existingMeta.get(normalizedPath);
      existingMeta.delete(normalizedPath);
      const mtimeMs = Math.trunc(st.mtimeMs);

      // Stat-first shortcut: stored mtime+size match → unchanged, zero reads.
      if (!paranoid && meta && meta.content_hash && meta.mtime_ms === mtimeMs && meta.size === st.size) {
        stats.statOnly++;
        unchanged.push(normalizedPath);
        continue;
      }

      let content: string;
      try {
        content = readFileSync(absPath, 'utf-8');
      } catch {
        continue; // unreadable — skip (and forget: deletion handled below)
      }
      stats.hashed++;

      const hash = hashContent(content);
      if (meta && meta.content_hash === hash) {
        // mtime moved but content didn't (git checkout, touch) — stamp the
        // fresh mtime so the next scan is stat-only again.
        db.touchFileMtime(projectId, normalizedPath, mtimeMs);
        unchanged.push(normalizedPath);
        continue;
      }

      const classification = classifyPath(normalizedPath, st.size);
      // `classifyPath` may demote a file to `excluded` based on size or
      // path tokens that the cheap `isHardExcluded` upstream missed.
      if (classification.tier === 'excluded') continue;
      const indegree = indegrees.get(normalizedPath);
      const promotedTier = applyGraphPromotion(classification.tier, indegree);
      const reason =
        promotedTier !== classification.tier
          ? `${classification.reason} + graph promotion (indegree=${indegree})`
          : classification.reason;
      toIndex.push({
        path: absPath,
        relativePath: normalizedPath,
        // content intentionally NOT carried — processFile reads lazily.
        hash,
        sizeBytes: st.size,
        lineCount: countLines(content),
        mtimeMs,
        tier: promotedTier as Exclude<FileIndexTier, 'excluded'>,
        mapperReason: reason,
      });
    }

    // Remaining entries in existingMeta are files to remove.
    if (!statSync(this.rootPath).isDirectory()) throw Error('Source root unavailable');
    const toRemove = Array.from(existingMeta.keys()).filter((rel) => {
      if (this.ig.ignores(rel)) return true;
      const entry = statSync(join(this.rootPath, rel), { throwIfNoEntry: false });
      return !entry?.isFile() || entry.size > this.maxFileSizeBytes;
    });

    return { toIndex, unchanged, toRemove, totalFiles: toIndex.length + unchanged.length, stats };
  }

  /** @deprecated kept for callers/tests — use content-hash.ts going forward. */
  static hashContent(content: string): string {
    return hashContent(content);
  }

  static countLines(content: string): number {
    return countLines(content);
  }
}
export type { ScanOptions } from './interfaces/scanner.js';
