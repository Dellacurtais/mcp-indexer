import { resolve } from 'node:path';
import Parser from 'web-tree-sitter';
import {
  EXTENSION_MAP,
  EXTRACTABLE_LANGUAGES,
  treeSitterWasmsOut,
  webTreeSitterWasm,
} from './constants/languages.js';
import type { GrammarInfo } from './interfaces/languages.js';

let initialized = false;

const languageCache = new Map<string, Parser.Language>();

/** Ensure web-tree-sitter WASM runtime is initialized (once). */
export async function initTreeSitter(): Promise<void> {
  if (initialized) return;
  await Parser.init({ locateFile: () => webTreeSitterWasm });
  initialized = true;
}

/** Get grammar info for a file extension (without dot). Returns null if unsupported. */
export function getGrammarForExtension(ext: string): GrammarInfo | null {
  return EXTENSION_MAP[ext.toLowerCase()] ?? null;
}

/** Check if a language has full symbol extraction support. */
export function isExtractable(language: string): boolean {
  return EXTRACTABLE_LANGUAGES.has(language);
}

/** Load (and cache) a tree-sitter Language from a WASM file name. */
export async function loadLanguage(wasmFile: string): Promise<Parser.Language> {
  const cached = languageCache.get(wasmFile);
  if (cached) return cached;

  const wasmPath = resolve(treeSitterWasmsOut, wasmFile);
  const lang = await Parser.Language.load(wasmPath);
  languageCache.set(wasmFile, lang);
  return lang;
}

/** Create a fresh Parser instance with the given language loaded. */
export async function createParser(wasmFile: string): Promise<Parser> {
  await initTreeSitter();
  const lang = await loadLanguage(wasmFile);
  const parser = new Parser();
  parser.setLanguage(lang);
  return parser;
}

/** Get all supported file extensions. */
export function getSupportedExtensions(): string[] {
  return Object.keys(EXTENSION_MAP);
}

/**
 * Drop the cached `Parser.Language` references so future loads re-read the
 * wasm. NOTE: this does NOT return memory to the OS — web-tree-sitter
 * 0.24.7 has no `Language.delete()` and the emscripten heap never shrinks.
 * It is a growth ceiling + clean-shutdown affordance, paired with the
 * shared extractor's idle disposal. `initialized` is intentionally left
 * set: `Parser.init` is once-per-process in web-tree-sitter.
 */
export function clearLanguageCache(): void {
  languageCache.clear();
}
