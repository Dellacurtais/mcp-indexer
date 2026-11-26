export function modelEndpoint(value: unknown): string {
  const url = new URL(String(value));
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash)
    throw Error('Use a model endpoint without embedded credentials or query parameters');
  return url.href;
}
