/** Models discovered (this process) to be responses-only — skip the chat probe. */
export const responsesOnly = new Set<string>();

export const UNSUPPORTED_COPILOT_API =
  /unsupported_api_for_model|not accessible via the \/chat\/completions|use the \/responses/i;
