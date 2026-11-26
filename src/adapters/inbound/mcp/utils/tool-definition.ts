export const definition = (
  name: string,
  description: string,
  properties: Record<string, unknown>,
  required: string[] = [],
) => ({
  name,
  description,
  inputSchema: { type: 'object' as const, properties, required, additionalProperties: false },
});
