export const IDENTIFIER_RE = /^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*$/;

export const QUALIFIED_CALL_RE = /^[A-Za-z_$][\w$]*::[A-Za-z_$][\w$]*$/;

export const QUESTION_RE = /\?$|^(how|why|what|where|when|which|como|por\s*que|onde|quando|qual)\b/i;

/**
 * Heuristic: tokens that look like CamelCase, snake_case, kebab-case or
 * dotted identifiers. If the query is mostly these it's a code lookup,
 * not a question.
 */
export const CODEY_TOKEN_RE = /^[A-Za-z_$][\w$.-]*$/;

export const STOPWORDS = new Set([
  'the',
  'a',
  'an',
  'is',
  'are',
  'do',
  'does',
  'of',
  'to',
  'in',
  'on',
  'for',
  'with',
  'and',
  'or',
  'que',
  'de',
  'da',
  'do',
  'um',
  'uma',
  'para',
  'com',
  'sem',
]);
