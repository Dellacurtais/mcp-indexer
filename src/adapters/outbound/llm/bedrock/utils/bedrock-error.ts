export function humanizeBedrockError(e: unknown, model: string): string {
  if (!(e instanceof Error)) return String(e);
  const name = e.name;
  const msg = e.message;
  if (name === 'AccessDeniedException' || /access denied|not authorized/i.test(msg)) {
    return `Bedrock access denied for "${model}" — check AWS creds + model access at console.aws.amazon.com/bedrock (modelaccess). ${msg}`;
  }
  if (name === 'ValidationException' && /model identifier|inference profile/i.test(msg)) {
    return `Bedrock rejected model id "${model}" — not enabled in your region, or it needs an inference-profile id (try --inference, e.g. us.${model}). ${msg}`;
  }
  if (name === 'ThrottlingException') return `Bedrock throttled "${model}" — retry after a backoff. ${msg}`;
  if (name === 'ResourceNotFoundException')
    return `Bedrock model "${model}" not found in this region. ${msg}`;
  return `Bedrock error (${name || 'unknown'}): ${msg}`;
}
