export function compileTextPattern(pattern: string, literal = false, caseSensitive = false) {
  const ci = !caseSensitive;
  const escaped = literal ? pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : pattern;
  let re: RegExp;
  let invalidPattern = false;
  try {
    re = new RegExp(escaped, ci ? 'i' : '');
  } catch {
    // Invalid regex — fall back to literal match instead of blocking the agent.
    re = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), ci ? 'i' : '');
    invalidPattern = true;
  }

  return { expression: re, invalidPattern };
}
