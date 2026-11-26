import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { FALLBACK_INSTRUCTIONS } from '../constants/scaffold.js';
import {
  PLAN_AGENT_SETTING,
  PLAN_AGENT_TOOL_REF,
} from '../../../../domain/projects/constants/editor-settings.js';
import { parseJsonc } from './parse-jsonc.js';
export function ensurePlanAgentTools(root: string, log: (message: string) => void): void {
  const vscodeDir = join(root, '.vscode');
  const path = join(vscodeDir, 'settings.json');

  if (!existsSync(path)) {
    if (!existsSync(vscodeDir)) mkdirSync(vscodeDir, { recursive: true });
    writeFileSync(
      path,
      JSON.stringify({ [PLAN_AGENT_SETTING]: [PLAN_AGENT_TOOL_REF] }, null, 2) + '\n',
      'utf8',
    );
    log(`wrote .vscode/settings.json — plan agent uses "${PLAN_AGENT_TOOL_REF}"`);
    return;
  }

  let obj: Record<string, unknown>;
  try {
    obj = parseJsonc(readFileSync(path, 'utf8'));
  } catch {
    log(
      `skip .vscode/settings.json — could not parse it. Add manually:  "${PLAN_AGENT_SETTING}": ["${PLAN_AGENT_TOOL_REF}"]`,
    );
    return;
  }
  const cur = Array.isArray(obj[PLAN_AGENT_SETTING])
    ? (obj[PLAN_AGENT_SETTING] as unknown[]).map(String)
    : [];
  if (cur.includes(PLAN_AGENT_TOOL_REF)) {
    log(`.vscode/settings.json already grants the plan agent "${PLAN_AGENT_TOOL_REF}"`);
    return;
  }
  obj[PLAN_AGENT_SETTING] = [...cur, PLAN_AGENT_TOOL_REF];
  writeFileSync(path, JSON.stringify(obj, null, 2) + '\n', 'utf8');
  log(
    `updated .vscode/settings.json — added "${PLAN_AGENT_TOOL_REF}" to ${PLAN_AGENT_SETTING} (note: reformatted; JSON comments not preserved)`,
  );
}

export function loadTemplate(template: string): string {
  try {
    return readFileSync(template, 'utf8');
  } catch {
    return FALLBACK_INSTRUCTIONS;
  }
}

export function writeIfAbsent(
  path: string,
  content: string,
  force: boolean,
  label: string,
  log: (message: string) => void,
): void {
  if (existsSync(path) && !force) {
    log(`skip ${label} — already exists (use --force to overwrite)`);
    return;
  }
  writeFileSync(path, content, 'utf8');
  log(`${existsSync(path) && force ? 'overwrote' : 'wrote'} ${label}`);
}
