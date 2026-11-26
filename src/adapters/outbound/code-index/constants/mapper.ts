/**
 * Files that match these patterns add no signal to the index — they are
 * lockfiles, build artefacts, vendored bundles, or huge generated blobs.
 * Each entry is matched as a literal substring or a glob-like suffix
 * check inside `classifyPath`. Keep them ordered roughly by frequency.
 */
export const HARD_EXCLUDE_SUFFIXES = [
  '.tsbuildinfo',
  '.lock',
  '.lockb',
  '.min.js',
  '.min.css',
  '.min.mjs',
  '.bundle.js',
  '.chunk.js',
  '.map',
  '.snap',
  '.pyc',
  '.class',
  '.o',
  '.a',
];

export const HARD_EXCLUDE_BASENAMES = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'bun.lockb',
  'composer.lock',
  'Cargo.lock',
  'Gemfile.lock',
  'poetry.lock',
  'go.sum',
  'mix.lock',
]);

export const HARD_EXCLUDE_DIRS = [
  'node_modules/',
  '.git/',
  '.mcp-indexer/',
  'dist/',
  'build/',
  '.next/',
  '.nuxt/',
  '.turbo/',
  '.parcel-cache/',
  '.cache/',
  'coverage/',
  '__pycache__/',
  '.pytest_cache/',
  '.mypy_cache/',
  '.tox/',
  'target/',
  'vendor/',
  'venv/',
  '.venv/',
  '.idea/',
  '.vscode/',
  'storybook-static/',
  '.serverless/',
  // .NET / Angular / Gradle build output & cache (safe set — bin/ and packages/
  // are intentionally excluded since they can hold source in some projects).
  'obj/',
  '.vs/',
  '.angular/',
  '.gradle/',
];

/**
 * Files that still get indexed but rarely drive answers. The scanner
 * currently treats them like `support`; a future pass can route them
 * to FTS-only based on query intent.
 */
export const ON_DEMAND_PATTERNS = [
  /(^|\/)__tests__\//,
  /(^|\/)__mocks__\//,
  /(^|\/)tests?\//,
  /\.test\.[jt]sx?$/,
  /\.spec\.[jt]sx?$/,
  /\.stories\.[jt]sx?$/,
  /\.fixture\.[jt]sx?$/,
  /(^|\/)fixtures?\//,
  /(^|\/)e2e\//,
  /(^|\/)docs?\//,
  /(^|\/)examples?\//,
  /(^|\/)samples?\//,
  /\.md$/,
  /\.mdx$/,
  /(^|\/)migrations?\//,
];

/** Path fragments that flag a file as a likely-`core` entrypoint. */
export const CORE_HINTS = [
  /\/(server|router|routes|api|controllers?|services?|models?|stores?|providers?|schemas?|use[-_]cases?)\//,
  /\/(index|main|app|server|client)\.[jt]sx?$/,
  /\/types?\.[jt]sx?$/,
];

/**
 * In-degree threshold above which a `support` file is promoted to
 * `core`. Heuristic: if more than ~3 other files import it, it's a
 * shared module worth pre-embedding regardless of its path.
 */
export const CORE_PROMOTION_INDEGREE = 4;
