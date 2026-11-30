import type { FileLayer } from '../../../../../domain/code/interfaces/index.js';

export const LAYERS = new Set<FileLayer>([
  'presentation',
  'business',
  'data',
  'infrastructure',
  'config',
  'test',
  'unknown',
]);

export const ANALYZE_SYSTEM =
  'You are a code archaeologist. Read the file and reply with ONLY compact JSON ' +
  '(no markdown fences, no prose):\n' +
  '{"summary":"<one sentence, max 18 words, what the file does and its role>",' +
  '"concepts":["up to 5 short lowercase tags"],' +
  '"layer":"presentation|business|data|infrastructure|config|test|unknown"}';

export const SYNTH_SYSTEM =
  'You are a software architect. Given a list of key files (path — summary [layer]), ' +
  'write a tight 3-5 sentence overview of the system architecture: its layers, the ' +
  'main flow, and notable hubs. Plain prose, no markdown headings.';
