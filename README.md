# mcp-indexer

**English** · [Português](README.pt-BR.md)

`mcp-indexer` provides the `code-context` CLI, a local dashboard and an MCP server for searching source code and documentation together. A code hit points to a file and line. A documentation hit points to a passage, section and source, including a page or anchor when available.

## Open the dashboard

From the cloned repository, use Node.js 22 and pnpm 10.22.0.

```sh
pnpm install --frozen-lockfile
pnpm build
node dist/cli/index.js ui
```

The CLI opens the dashboard at `http://127.0.0.1:7333` by default. If that port is in use, run `node dist/cli/index.js ui --port 7334`. Open **Projetos** to register a repository, or **Documentação** to add a manual. Keep the process running while using the dashboard.

In **Documentação**, choose **Arquivo ou pasta** for local material or **Site** to set the crawl depth and page limit. Select a collection to index it, link it to a project or read search results. Press `/` outside a field to focus code search. On phones, the five views are in the bottom navigation.

## Connect models and use the dashboard

- Under **Configuração → Chaves de API**, save your OpenRouter, OpenAI API or Anthropic API keys and select **Verificar chave**. Choose providers and models for **Enriquecimento** and **Explorer** independently. Run enrichment with `code-context enrich` and the Explorer through the `agent_explore` MCP tool.
- Under **Configuração → ChatGPT pelo Codex**, select **Conectar conta ChatGPT**, open the OpenAI sign-in page and return after authorizing. Install Codex CLI and make `codex` available in your shell, or set `CODE_CONTEXT_CODEX_BINARY` to the executable path. Codex manages a separate session in `<MCP_DATA_DIR>/chatgpt-codex` and uses your account's access and limits.
- Under **Projetos**, add a folder, set **Perfil de busca**, and select **Indexar**. Open **Busca** to find files and symbols by identifier or question.
- Under **Documentação**, add files, folders or websites, choose a collection, configure **Embeddings e reranking**, and select **Indexar coleção**. Search and read passages in the same view.

E5 and Granite run locally. OpenRouter and the OpenAI API provide remote embeddings. OpenRouter also supports a reranking model such as `nvidia/nemotron-3.5-rerank-8b:free`. Anthropic API and ChatGPT through Codex supply generation for enrichment and the Explorer. Remote embedding sends the indexed text to the selected provider. Generation costs are estimates. [Semantic profiles and index publication](docs/rag/README.md) · [Codex authentication](https://developers.openai.com/codex/auth)

## Search a repository and its manual

In a second terminal at the root of this clone, index the code and the `docs/rag` collection. The default local E5 model may download weights on its first run.

```sh
node dist/cli/index.js index .
node dist/cli/index.js search "Where are symbol bodies included in vector search?" . --mode hybrid --limit 10
node dist/cli/index.js docs add manual docs/rag
node dist/cli/index.js docs index manual
node dist/cli/index.js docs link manual .
node dist/cli/index.js docs search manual "Como a geração anterior continua disponível?" --mode hybrid --limit 5
node dist/cli/index.js docs status manual
```

Collections accept Markdown, TXT, HTML, text PDFs and documentation sites. Add a site with `docs add manual <URL> --depth 2 --pages 60`. A collection can serve several projects. A project session can read only its linked collections.

Configure an MCP client to launch one of these stdio commands.

```sh
node dist/cli/index.js serve .
# Collection-only session
node dist/cli/index.js serve --collection manual
```

`rag_search_docs` returns passage IDs. Pass an ID as `chunk_id` to `rag_read_doc` or browse sections with `rag_doc_outline`. In a project session, `pack_context` can return the implementation and its documentation in one call.

```json
{"name":"pack_context","arguments":{"query":"How is a complete semantic generation published?","sources":["code","docs"]}}
```

## Retrieval quality

The November 26, 2026 benchmark used the same 24 conceptual code questions and 20 documentation questions for each model. A code hit required the expected file in the top 10. A documentation hit required the expected source and section in the top 5.

| Hybrid search | Code · top 10 | Docs · top 5 |
|---|---:|---:|
| E5 local | 9/24 | 18/20 |
| Granite local | 14/24 | 19/20 |
| Nemotron 3.5 over OpenRouter | **22/24** | **20/20** |
| Nemotron 3.5 with the NVIDIA reranker | 19/24 | **20/20** |

The targets were 22/24 for code and 16/20 for documentation. Vector-only Nemotron retrieved 23/24 code files. The code experiment used 5,815 of 6,961 vectors after 28 batches received HTTP 422. Documentation had full coverage. All 24 target code files had at least one vector. With reranking, the correct documentation section rose from first place on 17 questions to first place on all 20. [Benchmark and per-question ranks](docs/rag/avaliacao.md#benchmark-de-modelos-no-mcp-indexer)

On November 27, adding the matching body window to the reranker input retrieved **24/24 code files in the top 10**, including 17 at rank one, with the same index and candidates. [Code reranking results](docs/rag/avaliacao.md#reranker-de-código-com-o-trecho-correspondente)

E5 is the default embedding model and reranking starts disabled. Choose Granite, OpenRouter or a compatible HTTP service per project or collection. [Semantic profiles](#semantic-profiles-and-reranking) · [Architecture](docs/rag/README.md) · [Engineering rules](AGENTS.md)

---

## Table of contents

- [Open the dashboard](#open-the-dashboard)
- [Search a repository and its manual](#search-a-repository-and-its-manual)
- [Retrieval quality](#retrieval-quality)
- [How it works](#how-it-works)
- [Requirements](#requirements)
- [Install & build](#install--build)
- [Global CLI install](#global-cli-install)
- [Quick start](#quick-start)
- [CLI reference](#cli-reference)
- [Indexing](#indexing)
- [Enrichment with Bedrock or Copilot](#enrichment-with-bedrock-or-copilot)
- [Semantic profiles and reranking](#semantic-profiles-and-reranking)
- [Configuration & `.env`](#configuration--env)
- [Editor setup (Copilot agent mode)](#editor-setup-copilot-agent-mode)
- [Agent skill (make Copilot use it)](#agent-skill--make-copilot-use-it)
- [MCP tools](#mcp-tools)
- [Data & storage](#data--storage)
- [Troubleshooting](#troubleshooting)
- [Publishing & distribution](#publishing--distribution)

---

## How it works

```
1) index  (you, once)            2) serve  (the editor spawns this)
   tree-sitter + FTS  ─┐            stdio MCP server ──reads──┐
   local ONNX embeds  ─┼─→ SQLite index + sqlite-vec ←────────┤  hybrid search + tools

```

Indexing is an explicit step (`index`). The MCP server (`serve`) reads that on-disk index and
serves the tools — it connects **instantly** (no indexing on connect) and runs a hardened
incremental watcher so edits during a session are reflected. The index file is the shared state;
multiple editors can serve the same repo.

Layers shown by `get_architecture` are derived **locally and for free** from path/role heuristics
+ the dependency graph (works across TypeScript/Angular, .NET, Python, PHP, Java, Go…). The
optional `enrich` pass upgrades the most important files with LLM-verified summaries and layers.

---

## Requirements

- **Node 22+** (the native modules are built for the Node ABI).
- **pnpm** (`npm i -g pnpm`).
- Native toolchain for `better-sqlite3` / `onnxruntime-node` (prebuilt binaries cover most
  platforms; Windows/macOS/Linux x64 + arm64 work out of the box).
- *(optional)* AWS account with Bedrock model access — only for `enrich`.

---

## Install & build

```bash
git clone --branch feature/rag-update https://github.com/Dellacurtais/mcp-indexer.git
cd mcp-indexer
pnpm install      # builds native modules (better-sqlite3, sqlite-vec, onnxruntime-node)
pnpm build        # TypeScript → dist/
```

> The repo ships an `.npmrc` with `shamefully-hoist=true`. It's required so the optional AWS SDK's
> deep transitive tree resolves at runtime under pnpm — leave it in place.

---

## Global CLI install

Put `code-context` on your PATH as a symlink to your build, so `pnpm build` updates it with no
reinstall:

```bash
cd /abs/path/to/mcp-indexer && npm link     # → `code-context` available everywhere
# update after code changes:  pnpm build      (the linked command points at dist/)
# uninstall:                  npm unlink -g code-context
```

(For distributing to others without the source, see [Publishing & distribution](#publishing--distribution).)

---

## Quick start

```bash
# 1. Index the repo once (foreground, shows progress). Re-run anytime to refresh.
code-context index /abs/path/to/your/repo

# 2. Check coverage.
code-context status /abs/path/to/your/repo

# 3. Query from the terminal (sanity check).
code-context search "where is auth handled" /abs/path/to/your/repo

# 4. Point your editor at `serve` (see Editor setup) — that's what Copilot talks to.
```

On the first `index` with embeddings enabled, the local model (~100 MB,
`Xenova/multilingual-e5-small`) downloads once to `~/.mcp/models`; after that it's fully offline.
`serve` requires an **explicit, real project path** or editor-provided roots (it refuses your home
dir or a drive root).

---

## CLI reference

```bash
code-context index   [repo]             # build/refresh the index   (--watch, --no-embeddings)
code-context serve   [repo]             # the MCP server for an editor (omit repo to auto-detect roots)
code-context status  [repo]             # files / symbols / vector coverage
code-context search  "<query>" [repo]   # query the index  (--mode, --type, --limit, --lang, --exclude-lang)
code-context enrich  [repo]             # OPTIONAL LLM pass (Bedrock or Copilot) — see below
code-context install [repo]             # scaffold .github/copilot-instructions.md  (--mcp, --agents, --force)
code-context ui                         # local dashboard: projects, providers, models, search (127.0.0.1:7333)
code-context login   copilot            # connect GitHub Copilot (device flow) — use your plan as the LLM
code-context projects                   # list every indexed project
```

| Command | Key options |
|---|---|
| `index` | `--no-embeddings` (structural + FTS only, skip the model), `--watch` (stay alive, incremental) |
| `serve` | `--collection <name>` serves a documentation collection over stdio. Project sessions also accept `--no-embeddings` and `--no-watch`. |
| `docs` | `add`, `list`, `link`, `unlink`, `index`, `profile`, `status`, `search` |
| `profile` / `probe` | Configure a project embedding profile or test a provider on two sample passages. |
| `search` | `--mode auto\|fts\|vector\|hybrid`, `--type files\|symbols\|all`, `--limit <n>`, `--lang ts,py`, `--exclude-lang css,scss` |
| `enrich` | `--kind bedrock\|copilot\|mock`, `--limit`, `--budget`, `--model`, `--inference`, `--min-lines`, `--dry-run`, `--synthesize` |
| `ui` | `--port <n>`, `--no-open` |
| `login` | `copilot` (the only provider today) |

`[repo]` is optional everywhere — `cd` into your repo and omit it, and the command uses the
**current directory** (the home dir / a drive root are refused). All projects share one index at
`~/.code-context/index.db` (override with `MCP_DATA_DIR`).

---

## Dashboard (`code-context ui`)

The dashboard binds to loopback. `code-context ui --port 7334 --no-open` prints the address so you can open it manually. Its five tabs use Portuguese labels.

| Tab | What you can do |
|---|---|
| Projetos | Register a repository, start indexing, follow live progress and inspect coverage. |
| Documentação | Register sources, index collections, link them to projects, search and open the cited passage. |
| Busca | Run code searches against an indexed project and inspect ranked files and symbols. |
| Configuração | Manage Copilot sign-in, Bedrock settings and model choices for enrichment and Explorer. |
| Explorer | Inspect completed and failed runs, tool calls, usage, duration and reports. |

---

## Indexing

- **Incremental by default** — re-running `index` only reprocesses files whose content hash
  changed (stat-first scan). Cheap to run often.
- **`--watch`** keeps the process alive and refreshes the index on file changes (debounced). The
  `serve` command runs the same watcher in-process during an editor session (disable with
  `--no-watch`).
- **`--no-embeddings`** skips the ONNX model entirely — you still get tree-sitter symbols + FTS
  (grep/skeleton/structure work), just no semantic vector search.
- **What's ignored** — `node_modules`, `.git`, build output (`dist`, `build`, `target`, `obj`, `.vs`,
  `.angular`, …), the repo's root `.gitignore`, and binaries, all automatically. Add a
  **`.mcpindexignore`** file at the repo root (same syntax as `.gitignore`) for project-specific rules.
- **Offline / air-gapped** — the embedding model (~100 MB) downloads on first index to
  `~/.mcp/models`. Pre-seed it (copy the cache, or set `MCP_MODEL_CACHE_DIR` to a shared location) to
  index with embeddings without network access.

---

## Enrichment with Bedrock or Copilot

Everything above is local and free. `enrich` optionally uses an LLM to add **one-line file
summaries**, **concept tags**, **verified layers**, and a **project architecture synthesis** for
the **most depended-on files** — exactly what most reduces an agent's investigative reading. It's
**off** unless you ask for it, and it's budgeted. Backend = AWS Bedrock, **or your GitHub Copilot
subscription** (`code-context login copilot` once → ~zero per-token cost), or an offline mock.

```bash
# Preview the targets (ranked by in-degree) — no cost:
code-context enrich <repo> --dry-run

# Run the whole pipeline offline with fake summaries (proves the wiring):
code-context enrich <repo> --mock --synthesize

# Use your Copilot subscription (connect once; ~free):
code-context login copilot
code-context enrich <repo> --kind copilot --model gpt-4o-mini --limit 100

# Or AWS Bedrock — credentials from your env / ~/.aws / instance role (see Configuration):
export CODE_CONTEXT_ANALYSIS=bedrock
code-context enrich <repo> --limit 100 --budget 0.50

# Inference-profile-only models (Nova, newer Claude) need a region prefix:
code-context enrich <repo> --model amazon.nova-lite-v1:0 --inference        # → us./eu./apac.
code-context enrich <repo> --model us.anthropic.claude-3-5-sonnet-20241022-v2:0
```

**How it stays cheap and useful**

- **Targets only stale, high-in-degree files** — the `semantic_hash` gate means a re-run after
  edits re-touches just the changed files; `--limit` caps how many you pay for; `--min-lines`
  skips trivially small files.
- **Budget hard-stop** — `--budget <usd>` (default `$MCP_INDEX_BUDGET` or `$1.00`) stops the run
  when spend is reached; every call's cost is logged (`code-context status` / cost table).
- **Model** — default `amazon.titan-text-express-v1`. Override with `--model` /
  `CODE_CONTEXT_ANALYSIS_MODEL`. Uses the Bedrock **Converse** API, so Titan, Nova, Claude, Llama,
  etc. all work through one path.
- **Results flow automatically** into `get_file_skeleton` (a `Summary:` line),
  `get_file_structure`, `get_architecture` (real layers + a synthesis paragraph at the top), and
  `get_project_pulse`. Nothing else to wire — restart the editor's MCP server to see it.

**Dependency footprint** — `@aws-sdk/client-bedrock-runtime` ships as an **optional dependency**:
`pnpm install` pulls it by default but it's loaded lazily, so `index`/`serve`/`search` never touch
it. To skip it entirely: `pnpm install --no-optional`.

---

## Semantic profiles and reranking

Enable local code reranking with `code-context profile . e5 --reranker Xenova/bge-reranker-base`. Switch a collection with `code-context docs profile manual granite` followed by `code-context docs index manual`. The new generation becomes active after coverage verification. [Models and HTTP options](docs/rag/README.md)

Test both NVIDIA models using two fixed sample passages and the OpenRouter connection enabled in CodeStudio.

```sh
code-context probe openrouter --use-codestudio --model nvidia/nemotron-3.5-embed-1b:free --revision 20261021 --dimensions 2048 --protocol input-type --reranker nvidia/nemotron-3.5-rerank-8b:free
```

The same options work with `profile <project>` and `docs profile <collection>`. With an OpenRouter API key in `OPENROUTER_API_KEY`, omit `--use-codestudio`. Other compatible providers use `remote --base-url <url>`. [Configuration and retrieval examples](docs/rag/README.md#openrouter-e-outros-provedores)

---

## Configuration & `.env`

Instead of exporting variables, drop them in a `.env` file. Two locations are loaded, in this
precedence:

```
shell env   >   ./.env (cwd)   >   ~/.code-context/.env (global)
```

The **global** `~/.code-context/.env` is loaded no matter where you run `code-context` — the best
home for credentials. Copy [`.env.example`](.env.example) to get started:

```dotenv
# ~/.code-context/.env   (Windows: C:\Users\<you>\.code-context\.env)
CODE_CONTEXT_ANALYSIS=bedrock
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=AKIA...
AWS_SECRET_ACCESS_KEY=...
# optional:
# CODE_CONTEXT_ANALYSIS_MODEL=amazon.nova-lite-v1:0
# CODE_CONTEXT_ANALYSIS_INFERENCE=1
# MCP_INDEX_BUDGET=1.00
```

Because the global `.env` is also read by `serve`, enrichment works straight from the editor's MCP
server too — no credentials in the editor launcher config.

### Environment variables

| Var | Default | Purpose |
|---|---|---|
| `MCP_SERVER_NAME` | `code-context` | Name shown to the MCP client in the handshake |
| `MCP_OUTPUT_CAP_LEVEL` | `economic` | Output density: `economic` → `ultra` |
| `MCP_TOOLS` | `core` | Tools advertised by a project session. Choose `core`, `full` or a comma-separated list of tool names. |
| `MCP_EXEC` | — | `1` adds the opt-in `exec_command`/`write_stdin`/`list_sessions` shell tools ON TOP of the read-only set (never replaces them). Use only in trusted projects |
| `CODE_CONTEXT_EXPLORER_PROVIDER` / `_MODEL` / `_INFERENCE` | enrich backend | Provider+model for the `agent_explore` sub-agent (set in the dashboard). Bounds: `MCP_EXPLORE_MAX_CALLS`/`_BUDGET`/`_TIMEOUT_MS`. `MCP_EXPLORE_POLL_MS` (20000) = how long each `agent_explore`/`agent_explore_result` call blocks — keep under your MCP client's timeout; raise it (if your client allows) for fewer polls |
| `MCP_DATA_DIR` | `~/.code-context` | Index DB + global `.env` location |
| `MCP_MODEL_CACHE_DIR` | `~/.mcp/models` | Local ONNX model cache |
| `MCP_EMBEDDING_MODEL` | `Xenova/multilingual-e5-small` | Local embedding model |
| `MCP_INDEX_BUDGET` | `1.00` | Default USD cap for an `enrich` run |
| `CODE_CONTEXT_ANALYSIS` | — | `bedrock` or `mock` — enables the `enrich` provider |
| `CODE_CONTEXT_ANALYSIS_MODEL` | `amazon.titan-text-express-v1` | Bedrock model id |
| `CODE_CONTEXT_ANALYSIS_INFERENCE` | — | `1` → prepend the region inference-profile prefix |
| `AWS_REGION` / `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_SESSION_TOKEN` | — | Bedrock credentials (or use `~/.aws`, SSO, instance role) |
| `MCP_INDEX_WORKER_URL` | — | Optional remote embeddings (Cloudflare) instead of local |
| `QDRANT_URL` / `PINECONE_HOST`+`PINECONE_API_KEY` | — | Optional remote vector store |

---

## Editor setup (Copilot **agent mode**)

`serve` auto-detects the open project from the editor's **MCP workspace roots** — so you usually
**don't pass a path**. No prior `index` is required either: when the index is empty the agent can
call the `reindex` tool (or just ask it to "reindex"). Pass an explicit path only if your editor
doesn't expose roots.

> MCP tools are only visible in Copilot Chat's **Agent** mode (not Ask/Edit).

### VS Code — `.vscode/mcp.json` (commit it to share with the repo)

```json
{
  "servers": {
    "code-context": {
      "command": "node",
      "args": ["/abs/path/to/code-context/dist/cli/index.js", "serve"],
      "env": { "MCP_SERVER_NAME": "code-context", "MCP_OUTPUT_CAP_LEVEL": "economic" }
    }
  }
}
```

### JetBrains (IntelliJ IDEA / PyCharm / WebStorm)

Copilot icon in the status bar → **Edit Settings** → **Model Context Protocol** → **Configure**
(opens the global `~/.config/github-copilot/intellij/mcp.json`). Try **without a path** first:

```json
{
  "servers": {
    "code-context": {
      "command": "node",
      "args": ["/abs/path/to/code-context/dist/cli/index.js", "serve"],
      "env": { "MCP_SERVER_NAME": "code-context" }
    }
  }
}
```

If a tool reports *"no workspace detected"* (some JetBrains Copilot builds don't expose roots yet),
add the **explicit absolute path** as the last arg: `"serve", "D:/abs/path/to/your/repo"`.

---

## Agent skill — make Copilot use it

The server ships a usage guide in its MCP handshake (`instructions`), but to make the agent *reach
for* these tools, add repository **custom instructions** — the "skill" Copilot honors in VS Code,
JetBrains and github.com. The canonical file is `.github/copilot-instructions.md` (read on every
Copilot chat/agent request). Scaffold it with one command from inside your repo:

```bash
code-context install                 # writes <repo>/.github/copilot-instructions.md
code-context install --mcp --index   # …and .vscode/mcp.json + build the index now (one-shot setup)
code-context install --agents        # …and a root AGENTS.md (cross-agent standard)
# --force overwrites an existing file; pass a path to target another repo.
```

The instructions tell the agent to call `pack_context`/`search`/etc. to ground its work before
guessing or reading whole files. (Prefer `.github/copilot-instructions.md`; `AGENTS.md` is the
emerging cross-tool standard and coexists with it — JetBrains also reads nested `AGENTS.md` /
`CLAUDE.md` via Settings → GitHub Copilot → Customizations.)

### Plan agent (VS Code, experimental)

By default MCP tools are available in **agent mode** but NOT to VS Code's **Plan agent** (the
research/planning phase behind `/plan`). To let the plan agent research with code-context, add its
tools to the experimental `github.copilot.chat.planAgent.additionalTools` setting. **`code-context
install --mcp` does this for you** — it writes/merges `.vscode/settings.json`:

```jsonc
// .vscode/settings.json  (workspace) — or your USER settings.json for all repos
{
  "github.copilot.chat.planAgent.additionalTools": ["code-context/*"]
}
```

The reference format is **`<server-key>/<tool>`**, or **`<server-key>/*`** for all of a server's
tools. The `<server-key>` is the key in `.vscode/mcp.json` (here `code-context`). To scope it instead
of `*`, list specific tools, e.g. `"code-context/agent_explore"`, `"code-context/pack_context"`,
`"code-context/search"`. Type `#` in Copilot Chat to see the exact tool ids your VS Code build
exposes. (The setting is experimental and VS Code-only; agent mode needs none of this.)

---

## MCP tools

**Start here:** `pack_context` (one-shot dense digest), `get_project_pulse`, `get_architecture`,
`get_repo_map`.

| Group | Tools |
|---|---|
| Orientation | `pack_context`, `get_project_pulse`, `get_project_overview`, `get_project_stats`, `get_architecture`, `get_repo_map` |
| Search | `search`, `grep_code`, `search_by_kind`, `search_concepts`, `semantic_neighbors` |
| Documentation | `rag_search_docs`, `rag_read_doc`, `rag_doc_outline` |
| File / outline | `get_file_skeleton`, `get_file_structure`, `read_file`, `list_directory` |
| Symbols | `find_references`, `get_symbol_body`, `get_class_members`, `get_hierarchy`, `find_implementations`, `prepare_edit` |
| Graph | `get_dependencies`, `get_dependents` |
| Explore | `agent_explore` / `agent_explore_result` — delegate a "find/understand/where" investigation to a CHEAP sub-agent model (set in the dashboard). It runs a no-turn-limit read-only loop and returns a FULL, uncapped markdown report (files+lines, symbols, snippets, deps), so the expensive model spends no tokens exploring. Runs in the BACKGROUND: `agent_explore` returns the report if it finishes fast, else a job id — poll it with `agent_explore_result` (each call long-polls under the client timeout) |
| Index | `reindex` (agent-triggered build/refresh from chat — no terminal needed) |

By default `serve` advertises a **lean core** (16 tools) — agents pick tools more accurately from a
small set. Set `MCP_TOOLS=full` for the whole table above, or `MCP_TOOLS=search,read_file,…` for a
custom subset. Code search returns Markdown. Documentation tools return JSON with citation metadata.

**Opt-in `exec`** (off by default): set `MCP_EXEC=1` (or toggle it in the dashboard) to add
`exec_command` / `write_stdin` / `list_sessions` — real shell sessions scoped to the project root —
**on top of** the read-only tools (they always coexist; exec never replaces them). Use only in
trusted projects.

---

## Data & storage

```
~/.code-context/
├── index.db          # the SQLite index (FTS + sqlite-vec + symbols) for every project
└── .env              # optional global config (loaded by every command incl. serve)

~/.mcp/models/        # cached local ONNX models (embeddings + reranker)
```

Override the data dir with `MCP_DATA_DIR`. The index is the only shared state — deleting it just
means the next `index` rebuilds from scratch.

---

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| **`serve` says "no workspace detected"** | Your editor didn't expose MCP roots — pass the explicit repo path as the last `serve` arg. |
| **MCP tools not visible** | You're in Copilot **Ask/Edit** mode — switch the chat dropdown to **Agent**. |
| **`enrich`: "requires @aws-sdk/client-bedrock-runtime"** | Optional dep was skipped — run `pnpm install` (without `--no-optional`). |
| **`enrich`: `CredentialsProviderError`** | No AWS creds — set them in `~/.code-context/.env` or your shell / `~/.aws`. |
| **`enrich`: model "ValidationException / inference profile"** | The model needs an inference profile — pass `--inference` or the full `us.`/`eu.`/`apac.` id. |
| **`pnpm install` → `ERR_PNPM_EPERM: unlink better_sqlite3.node` (Windows)** | A running `code-context serve` (often launched by the IDE's Copilot LSP) holds the native module open. Stop/pause Copilot (or kill the `code-context serve` / `copilot-language-server` process), then reinstall. |
| **`Cannot find module 'tslib'` from `@aws-sdk`** | The `.npmrc` `shamefully-hoist=true` must be present, and `tslib` is a pinned dep — re-run `pnpm install`. |
| **`better-sqlite3` ABI / `NODE_MODULE_VERSION` mismatch** | Native module built for a different Node — `pnpm rebuild better-sqlite3` under Node 22. |
| **Embeddings stuck at low %** | Run `code-context index <repo>` from the terminal (worker-backed backfill) and watch `code-context status`. |

---

## Publishing & distribution

The package is marked `"private": true` as a safety guard. Pick a distribution channel:

### A. Tarball (simplest — share a file, no registry)

```bash
pnpm build
npm pack                       # → code-context-0.1.0.tgz  (contains dist/ + templates/ + .env.example)

# on the target machine (Node 22+):
npm i -g ./code-context-0.1.0.tgz     # installs the `code-context` bin + rebuilds native modules
```

### B. npm registry (public or private)

1. In `package.json`, remove `"private": true` (or set it `false`), and ensure a publish allowlist
   + build hook so only the built artifacts ship:

   ```jsonc
   {
     "files": ["dist", "templates", ".env.example", "README.md"],
     "scripts": { "prepublishOnly": "pnpm build" }
   }
   ```

2. Publish:

   ```bash
   npm login                       # (or set //registry/:_authToken in ~/.npmrc for a private registry)
   npm publish                     # public
   npm publish --access public     # public scoped package (@scope/code-context)
   ```

   For a **private registry** (Verdaccio, GitHub Packages, CodeArtifact, Artifactory), point
   `publishConfig.registry` in `package.json` (or `~/.npmrc`) at it and `npm publish`.

3. Consumers install the global bin:

   ```bash
   npm i -g code-context           # or @scope/code-context
   code-context index <repo>
   ```

### Notes for distribution

- **Native modules** (`better-sqlite3`, `onnxruntime-node`, `sqlite-vec`) rebuild on the
  consumer's `install` for their platform/ABI — no need to ship binaries.
- **The AWS SDK** is optional; consumers who never run `enrich` can install with `--no-optional`.
- **Versioning** — bump with `npm version patch|minor|major` (tags + updates `package.json`); the
  `prepublishOnly` hook guarantees `dist/` is fresh on every publish.
- **First run downloads** the ONNX model (~100 MB) to `~/.mcp/models` once, unless the consumer
  uses `--no-embeddings` or a remote embeddings backend.

---

Built to keep the assistant grounded — index once, serve everywhere, enrich where it pays off.
