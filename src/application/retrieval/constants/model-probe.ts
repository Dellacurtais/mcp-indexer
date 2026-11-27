export const PROBE_QUERY = 'Which component evicts the least recently used entries?';
export const PROBE_EXPECTED_ID = 'cache';
export const PROBE_PASSAGES = [
  { id: 'button', text: 'The renderer paints a blue button on the screen.' },
  { id: PROBE_EXPECTED_ID, text: 'The cache stores values and evicts the least recently used entries.' },
];
