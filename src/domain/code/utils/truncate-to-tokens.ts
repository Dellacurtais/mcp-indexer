export function truncateToTokens(text: string, maxTokens?: number): string {
  if (!maxTokens || maxTokens <= 0) return text;
  const maxChars = maxTokens * 4;
  if (text.length <= maxChars) return text;
  return text.slice(0, maxChars) + `\n\n... [truncated to ~${maxTokens} tokens]`;
}
