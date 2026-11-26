import type { CodeQueryOptions } from '../../ports/interfaces/code-corpus.js';
import { bounded } from '../../../domain/retrieval/utils/text.js';
import {
  CODE_SEARCH_DEFAULT_LIMIT,
  CODE_SEARCH_MAX_LIMIT,
  FILTERED_SYMBOL_CANDIDATES_PER_HIT,
  SEARCH_CANDIDATES_PER_HIT,
} from '../constants/search.js';

function languageList(input: string | string[] | undefined) {
  const items = Array.isArray(input) ? input : typeof input === 'string' ? input.split(',') : [];
  return [...new Set(items.map((item) => String(item).trim().toLowerCase()).filter(Boolean))];
}

export function codeSearchLimit(
  value: number | undefined,
  fallback = CODE_SEARCH_DEFAULT_LIMIT,
  max = CODE_SEARCH_MAX_LIMIT,
) {
  const requested = Number(value ?? fallback);
  return bounded(Number.isSafeInteger(requested) ? Math.max(1, requested) : requested, fallback, max);
}

export function searchOptions(input: CodeQueryOptions) {
  const limit = codeSearchLimit(input.limit);
  const type = input.type ?? 'all';
  const languages = languageList(input.languages);
  const excludeLanguages = languageList(input.excludeLanguages);
  const expand = type !== 'files' && (languages.length > 0 || excludeLanguages.length > 0);
  const rankingLimit = expand
    ? Math.min(limit * FILTERED_SYMBOL_CANDIDATES_PER_HIT, CODE_SEARCH_MAX_LIMIT)
    : limit;
  return {
    options: { ...input, type, languages, excludeLanguages },
    limit,
    rankingLimit,
    depth: rankingLimit * SEARCH_CANDIDATES_PER_HIT,
  };
}
