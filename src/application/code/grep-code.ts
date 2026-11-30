import { minimatch } from 'minimatch';
import type { Project } from '../../domain/code/interfaces/index.js';
import type {
  TextSearchActions,
  TextSearchFiles,
  TextSearchIndex,
  TextSearchInput,
  TextSearchResult,
} from '../ports/interfaces/text-search.js';
import { buildContentMatchQuery } from '../../domain/code/utils/content-grep.js';
import { compileTextPattern } from '../../domain/code/utils/compile-text-pattern.js';
import { CONTENT_CANDIDATES, DEFAULT_MATCHES } from './constants/grep.js';

export class GrepCode implements TextSearchActions {
  constructor(
    private readonly index: TextSearchIndex,
    private readonly files: TextSearchFiles,
    private readonly contentEnabled: boolean,
  ) {}
  async search(project: Project, input: TextSearchInput): Promise<TextSearchResult> {
    const glob = input.glob?.replace(/\\/g, '/');
    const rows = this.index.listFiles(project.id, input.language);
    const paths = rows
      .filter((f) => (!input.layer || f.layer === input.layer) && (!glob || minimatch(f.path, glob)))
      .map((f) => f.path);
    const limit = input.limit ?? DEFAULT_MATCHES;
    const { expression, invalidPattern } = compileTextPattern(
      input.pattern,
      input.literal,
      input.caseSensitive,
    );
    const match =
      this.contentEnabled && buildContentMatchQuery(input.pattern, !!input.literal || invalidPattern);
    let candidates: string[] = [];
    if (match) {
      try {
        const allowed = new Set(paths);
        candidates = this.index
          .searchFileContents(project.id, match, CONTENT_CANDIDATES)
          .map((f) => f.path)
          .filter((f) => allowed.has(f));
      } catch {
        /* Older indexes can lack the content table. */
      }
    }
    const result: TextSearchResult = {
      hits: [],
      invalidPattern,
      indexed: rows.length,
      matched: paths.length,
      scanned: 0,
      capped: false,
      source: 'index',
    };
    if (candidates.length) result.hits = this.files.grep(project.root_path, candidates, expression, limit);
    if (candidates.length && result.hits.length >= limit) result.source = 'content';
    else {
      const seen = new Set(candidates);
      result.hits.push(
        ...this.files.grep(
          project.root_path,
          paths.filter((p) => !seen.has(p)),
          expression,
          limit - result.hits.length,
        ),
      );
    }
    if (!result.hits.length) {
      const disk = await this.files.scan(project.root_path, glob);
      result.scanned = disk.length;
      result.hits = this.files.grep(project.root_path, disk, expression, limit);
      if (result.hits.length) result.source = 'disk';
    }
    result.capped = result.hits.length >= limit;
    return result;
  }
}
