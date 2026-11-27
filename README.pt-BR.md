# mcp-indexer

[English](README.md) · **Português**

O `mcp-indexer` oferece a CLI `code-context`, um painel local e um servidor MCP para pesquisar código e documentação. Cada símbolo aponta para arquivo e linha. Cada passagem documental aponta para a seção e a fonte, com página ou âncora quando disponível.

## Abrir o painel

Na raiz do clone, use Node.js 22 e pnpm 10.22.0.

```sh
pnpm install --frozen-lockfile
pnpm build
node dist/cli/index.js ui
```

O comando abre o painel em `http://127.0.0.1:7333` por padrão. Se essa porta estiver ocupada, use `node dist/cli/index.js ui --port 7334`. Abra **Projetos** para cadastrar um repositório ou **Documentação** para adicionar um manual. Mantenha o processo em execução enquanto usar o painel.

Em **Documentação**, escolha **Arquivo ou pasta** para material local ou **Site** para definir a profundidade e o limite de páginas. Selecione uma coleção para indexar, vincular a um projeto ou ler as passagens encontradas. Pressione `/` fora de um campo para ir à busca de código. No celular, as cinco áreas ficam na barra inferior.

## Conectar modelos e operar pelo painel

- Em **Configuração → Chaves de API**, salve as chaves de OpenRouter, OpenAI API ou Anthropic API e use **Verificar chave**. Escolha os provedores e modelos de **Enriquecimento** e **Explorer** separadamente. O enriquecimento roda com `code-context enrich` e o Explorer com `agent_explore` no cliente MCP.
- Em **Configuração → ChatGPT pelo Codex**, clique em **Conectar conta ChatGPT**, abra o login da OpenAI e volte ao painel após autorizar. O Codex CLI precisa estar instalado e acessível pelo comando `codex`. Também é possível definir `CODE_CONTEXT_CODEX_BINARY` com o caminho do executável. A sessão é gerenciada pelo Codex em `<MCP_DATA_DIR>/chatgpt-codex` e usa o acesso e os limites da conta.
- Em **Projetos**, adicione a pasta, ajuste **Perfil de busca** e clique em **Indexar**. A aba **Busca** consulta arquivos e símbolos do projeto por identificador ou pergunta.
- Em **Documentação**, cadastre arquivos, pastas ou sites, escolha a coleção, ajuste **Embeddings e reranking** e clique em **Indexar coleção**. A busca e a leitura das passagens ficam na mesma aba.

O painel oferece E5 e Granite locais e embeddings remotos de OpenRouter e OpenAI API. O OpenRouter também aceita um modelo de reranking, como `nvidia/nemotron-3.5-rerank-8b:free`. Anthropic API e ChatGPT pelo Codex entram como provedores de geração no enriquecimento e no Explorer. Ao indexar com embeddings remotos, os trechos do projeto ou da coleção seguem para o provedor escolhido. Os custos mostrados para geração são estimativas. [Perfis e publicação de índices](docs/rag/README.md) · [Login do Codex](https://developers.openai.com/codex/auth)

## Pesquisar no repositório e no manual

Em outro terminal na raiz do clone, indexe o código e a coleção `docs/rag`. O E5 local pode baixar os pesos na primeira execução.

```sh
node dist/cli/index.js index .
node dist/cli/index.js search "Onde a busca vetorial inclui o corpo dos símbolos?" . --mode hybrid --limit 10
node dist/cli/index.js docs add manual docs/rag
node dist/cli/index.js docs index manual
node dist/cli/index.js docs link manual .
node dist/cli/index.js docs search manual "Como a geração anterior continua disponível?" --mode hybrid --limit 5
node dist/cli/index.js docs status manual
```

As coleções aceitam Markdown, TXT, HTML, PDFs com texto e sites de documentação. Para adicionar um site, use `docs add manual <URL> --depth 2 --pages 60`. Uma coleção pode atender vários projetos. Cada sessão de projeto tem acesso às coleções vinculadas.

Configure o cliente MCP para iniciar um destes comandos por stdio.

```sh
node dist/cli/index.js serve .
# Sessão exclusiva da coleção
node dist/cli/index.js serve --collection manual
```

`rag_search_docs` devolve IDs de passagens. Passe um ID como `chunk_id` a `rag_read_doc` ou navegue pelas seções com `rag_doc_outline`. Em uma sessão de projeto, `pack_context` pode devolver a implementação e a documentação na mesma chamada.

```json
{"name":"pack_context","arguments":{"query":"Como uma geração semântica completa é publicada?","sources":["code","docs"]}}
```

## Qualidade da busca

Na avaliação de 26 de novembro de 2026, os modelos responderam às mesmas 24 perguntas conceituais de código e 20 de documentação. Em código, o acerto exigiu o arquivo esperado no top 10. Em documentação, exigiu a fonte e a seção esperadas no top 5.

| Busca híbrida | Código · top 10 | Docs · top 5 |
|---|---:|---:|
| E5 local | 9/24 | 18/20 |
| Granite local | 14/24 | 19/20 |
| Nemotron 3.5 via OpenRouter | **22/24** | **20/20** |
| Nemotron 3.5 com reranker NVIDIA | 19/24 | **20/20** |

As metas eram 22/24 em código e 16/20 em documentação. A busca puramente vetorial do Nemotron recuperou 23/24 arquivos de código. O experimento de código usou 5.815 dos 6.961 vetores, após 28 lotes receberem HTTP 422. Os 24 arquivos esperados tinham ao menos um vetor. A documentação teve cobertura integral e, com reranking, a seção correta passou de 17 para 20 primeiros lugares. [Avaliação e posições por pergunta](docs/rag/avaliacao.md#benchmark-de-modelos-no-mcp-indexer)

Em 27 de novembro, o reranker recebeu também o trecho do corpo que correspondeu à consulta. No mesmo índice e com os mesmos candidatos, o híbrido recuperou **24/24 arquivos no top 10**, com 17 em primeiro lugar. [Resultados da rodada de código](docs/rag/avaliacao.md#reranker-de-código-com-o-trecho-correspondente)

O perfil padrão usa E5 local com reranking desligado. O projeto e a coleção podem escolher Granite, OpenRouter ou outro serviço HTTP compatível. [Perfis semânticos](#perfis-semânticos-e-reranking) · [Arquitetura](docs/rag/README.md) · [Regras de engenharia](AGENTS.md)

---

## Índice

- [Abrir o painel](#abrir-o-painel)
- [Pesquisar no repositório e no manual](#pesquisar-no-repositório-e-no-manual)
- [Qualidade da busca](#qualidade-da-busca)
- [Como funciona](#como-funciona)
- [Requisitos](#requisitos)
- [Instalação e build](#instalação-e-build)
- [Instalação global da CLI](#instalação-global-da-cli)
- [Início rápido](#início-rápido)
- [Referência da CLI](#referência-da-cli)
- [Indexação](#indexação)
- [Enriquecimento com Bedrock ou Copilot](#enriquecimento-com-bedrock-ou-copilot)
- [Perfis semânticos e reranking](#perfis-semânticos-e-reranking)
- [Configuração e `.env`](#configuração-e-env)
- [Configuração no editor (modo agente do Copilot)](#configuração-no-editor-modo-agente-do-copilot)
- [Skill do agente (fazer o Copilot usar)](#skill-do-agente--fazer-o-copilot-usar)
- [Ferramentas MCP](#ferramentas-mcp)
- [Dados e armazenamento](#dados-e-armazenamento)
- [Solução de problemas](#solução-de-problemas)
- [Publicação e distribuição](#publicação-e-distribuição)

---

## Como funciona

```
1) index  (você, uma vez)         2) serve  (o editor sobe isto)
   tree-sitter + FTS  ─┐             servidor MCP stdio ──lê──┐
   embeddings ONNX    ─┼─→ índice SQLite + sqlite-vec ←───────┤  busca híbrida + tools

```

Indexar é um passo explícito (`index`). O servidor MCP (`serve`) lê esse índice em disco e expõe
as ferramentas — conecta **instantaneamente** (não indexa ao conectar) e roda um watcher
incremental robusto, então edições durante a sessão são refletidas. O arquivo de índice é o estado
compartilhado; vários editores podem servir o mesmo repo.

As camadas mostradas pelo `get_architecture` são derivadas **localmente e de graça** a partir de
heurísticas de path/papel + o grafo de dependências (funciona em TypeScript/Angular, .NET, Python,
PHP, Java, Go…). O passo opcional `enrich` melhora os arquivos mais importantes com resumos e
camadas verificados por LLM.

---

## Requisitos

- **Node 22+** (os módulos nativos são compilados para a ABI do Node).
- **pnpm** (`npm i -g pnpm`).
- Toolchain nativo para `better-sqlite3` / `onnxruntime-node` (binários pré-compilados cobrem a
  maioria das plataformas; Windows/macOS/Linux x64 + arm64 funcionam de cara).
- *(opcional)* Conta AWS com acesso a modelos do Bedrock — só para o `enrich`.

---

## Instalação e build

```bash
git clone --branch feature/rag-update https://github.com/Dellacurtais/mcp-indexer.git
cd mcp-indexer
pnpm install      # compila módulos nativos (better-sqlite3, sqlite-vec, onnxruntime-node)
pnpm build        # TypeScript → dist/
```

> O repo traz um `.npmrc` com `shamefully-hoist=true`. Ele é necessário para a árvore transitiva do
> AWS SDK opcional resolver em runtime sob o pnpm — mantenha-o.

---

## Instalação global da CLI

Coloque `code-context` no PATH como um symlink para o seu build, então `pnpm build` atualiza sem
reinstalar:

```bash
cd /caminho/abs/para/code-context && npm link    # → `code-context` disponível em qualquer lugar
# atualizar após mudanças:  pnpm build            (o comando linkado aponta pra dist/)
# desinstalar:              npm unlink -g code-context
```

(Para distribuir sem o código-fonte, veja [Publicação e distribuição](#publicação-e-distribuição).)

---

## Início rápido

```bash
# 1. Indexe o repo uma vez (foreground, mostra progresso). Re-rode quando quiser pra atualizar.
code-context index /caminho/abs/para/seu/repo

# 2. Veja a cobertura.
code-context status /caminho/abs/para/seu/repo

# 3. Consulte pelo terminal (teste rápido).
code-context search "onde a autenticação é tratada" /caminho/abs/para/seu/repo

# 4. Aponte seu editor para o `serve` (veja Configuração no editor) — é com ele que o Copilot fala.
```

No primeiro `index` com embeddings ligados, o modelo local (~100 MB,
`Xenova/multilingual-e5-small`) baixa uma vez para `~/.mcp/models`; depois disso é totalmente
offline. O `serve` exige um **caminho de projeto real e explícito** ou roots fornecidos pelo
editor (ele recusa sua home ou a raiz do drive).

---

## Referência da CLI

```bash
code-context index   [repo]             # constrói/atualiza o índice   (--watch, --no-embeddings)
code-context serve   [repo]             # o servidor MCP para o editor (omita o repo p/ auto-detectar roots)
code-context status  [repo]             # arquivos / símbolos / cobertura de vetores
code-context search  "<query>" [repo]   # consulta o índice  (--mode, --type, --limit, --lang, --exclude-lang)
code-context enrich  [repo]             # passo LLM opcional (Bedrock ou Copilot) — veja abaixo
code-context install [repo]             # cria .github/copilot-instructions.md  (--mcp, --agents, --force)
code-context ui                         # painel local: projetos, provedores, modelos, busca (127.0.0.1:7333)
code-context login   copilot            # conecta o GitHub Copilot (device flow) — usa seu plano como LLM
code-context projects                   # lista todos os projetos indexados
```

| Comando | Opções principais |
|---|---|
| `index` | `--no-embeddings` (só estrutural + FTS, pula o modelo), `--watch` (fica vivo, incremental) |
| `serve` | `--collection <nome>` atende uma coleção por stdio. A sessão de projeto também aceita `--no-embeddings` e `--no-watch`. |
| `docs` | `add`, `list`, `link`, `unlink`, `index`, `profile`, `status`, `search` |
| `profile` / `probe` | Configura o perfil de um projeto ou testa o provedor com duas passagens de exemplo. |
| `search` | `--mode auto\|fts\|vector\|hybrid`, `--type files\|symbols\|all`, `--limit <n>`, `--lang ts,py`, `--exclude-lang css,scss` |
| `enrich` | `--kind bedrock\|copilot\|mock`, `--limit`, `--budget`, `--model`, `--inference`, `--min-lines`, `--dry-run`, `--synthesize` |
| `ui` | `--port <n>`, `--no-open` |
| `login` | `copilot` (único provedor hoje) |

`[repo]` é opcional em todos — dê `cd` no seu repo e omita: o comando usa o **diretório atual** (a
home / a raiz do drive são recusadas). Todos os projetos compartilham um índice em
`~/.code-context/index.db` (mude com `MCP_DATA_DIR`).

---

## Indexação

- **Incremental por padrão** — re-rodar `index` só reprocessa arquivos cujo hash de conteúdo mudou
  (scan stat-first). Barato de rodar com frequência.
- **`--watch`** mantém o processo vivo e atualiza o índice nas mudanças de arquivo (com debounce).
  O `serve` roda o mesmo watcher in-process durante a sessão do editor (desligue com `--no-watch`).
- **`--no-embeddings`** pula o modelo ONNX por completo — você ainda tem símbolos do tree-sitter +
  FTS (grep/skeleton/structure funcionam), só sem busca vetorial semântica.
- **O que é ignorado** — `node_modules`, `.git`, saída de build (`dist`, `build`, `target`, `obj`,
  `.vs`, `.angular`, …), o `.gitignore` da raiz e binários, tudo automático. Adicione um
  **`.mcpindexignore`** na raiz (mesma sintaxe do `.gitignore`) para regras por-projeto.
- **Offline / air-gapped** — o modelo de embedding (~100 MB) baixa no 1º index para `~/.mcp/models`.
  Pré-semeie (copie o cache, ou aponte `MCP_MODEL_CACHE_DIR` para um local compartilhado) para indexar
  com embeddings sem acesso à rede.

---

## Enriquecimento com Bedrock ou Copilot

Tudo acima é local e grátis. O `enrich` opcionalmente usa um LLM para adicionar **resumos de uma
linha por arquivo**, **tags de conceito**, **camadas verificadas** e uma **síntese de arquitetura
do projeto** para os **arquivos mais dependidos** — exatamente o que mais reduz a leitura
investigativa do agente. É **desligado** a menos que você peça, e é orçado. Backend = AWS Bedrock,
**ou sua assinatura do GitHub Copilot** (`code-context login copilot` uma vez → ~sem custo por token),
ou um mock offline.

```bash
# Pré-visualize os alvos (rankeados por in-degree) — sem custo:
code-context enrich <repo> --dry-run

# Roda o pipeline inteiro offline com resumos falsos (prova a fiação):
code-context enrich <repo> --mock --synthesize

# Use sua assinatura do Copilot (conecte uma vez; ~grátis):
code-context login copilot
code-context enrich <repo> --kind copilot --model gpt-4o-mini --limit 100

# Ou AWS Bedrock — credenciais do seu env / ~/.aws / role da instância (veja Configuração):
export CODE_CONTEXT_ANALYSIS=bedrock
code-context enrich <repo> --limit 100 --budget 0.50

# Modelos só de inference profile (Nova, Claude mais novo) precisam do prefixo de região:
code-context enrich <repo> --model amazon.nova-lite-v1:0 --inference        # → us./eu./apac.
code-context enrich <repo> --model us.anthropic.claude-3-5-sonnet-20241022-v2:0
```

**Como fica barato e útil**

- **Mira só arquivos stale e de alto in-degree** — o gate `semantic_hash` faz uma re-execução após
  edições re-tocar só os arquivos mudados; `--limit` limita quantos você paga; `--min-lines` pula
  arquivos pequenos demais.
- **Hard-stop por orçamento** — `--budget <usd>` (padrão `$MCP_INDEX_BUDGET` ou `$1.00`) para a
  execução ao atingir o gasto; o custo de cada chamada é registrado (`code-context status` / tabela
  de custos).
- **Modelo** — padrão `amazon.titan-text-express-v1`. Sobrescreva com `--model` /
  `CODE_CONTEXT_ANALYSIS_MODEL`. Usa a API **Converse** do Bedrock, então Titan, Nova, Claude,
  Llama etc. funcionam por um caminho só.
- **Os resultados fluem automaticamente** para `get_file_skeleton` (uma linha `Summary:`),
  `get_file_structure`, `get_architecture` (camadas reais + um parágrafo de síntese no topo) e
  `get_project_pulse`. Nada mais pra fiar — reinicie o servidor MCP do editor para ver.

**Footprint de dependência** — `@aws-sdk/client-bedrock-runtime` vem como **dependência opcional**:
o `pnpm install` traz por padrão, mas é carregado de forma preguiçosa, então `index`/`serve`/`search`
nunca o tocam. Para pular de vez: `pnpm install --no-optional`.

---

## Perfis semânticos e reranking

Use `code-context profile . e5 --reranker Xenova/bge-reranker-base` para habilitar o reranker local de código. Use `code-context docs profile manual granite` e `code-context docs index manual` para trocar o modelo da coleção. A publicação é atômica após a verificação de cobertura. [Modelos e opções HTTP](docs/rag/README.md)

O comando abaixo testa os dois modelos NVIDIA com duas passagens fixas e a conexão OpenRouter habilitada no CodeStudio.

```sh
code-context probe openrouter --use-codestudio --model nvidia/nemotron-3.5-embed-1b:free --revision 20261021 --dimensions 2048 --protocol input-type --reranker nvidia/nemotron-3.5-rerank-8b:free
```

Os mesmos argumentos funcionam em `profile <projeto>` e `docs profile <coleção>`. Para usar uma chave própria em `OPENROUTER_API_KEY`, omita `--use-codestudio`. Outros provedores compatíveis usam `remote --base-url <url>`. [Configuração e exemplos de busca](docs/rag/README.md#openrouter-e-outros-provedores)

---

## Painel de configuração (`code-context ui`)

O painel escuta em loopback. `code-context ui --port 7334 --no-open` imprime o endereço para abertura manual. As cinco abas atendem aos seguintes usos.

| Aba | O que permite fazer |
|---|---|
| Projetos | Cadastrar um repositório, iniciar a indexação, acompanhar o progresso ao vivo e consultar a cobertura. |
| Documentação | Cadastrar fontes, indexar coleções, vinculá-las a projetos, pesquisar e ler a passagem citada. |
| Busca | Consultar um projeto indexado e inspecionar os arquivos e símbolos retornados. |
| Configuração | Conectar o Copilot, configurar o Bedrock e escolher modelos para enriquecimento e Explorer. |
| Explorer | Inspecionar execuções concluídas ou com falha, chamadas de ferramentas, consumo, duração e relatórios. |

---

## Configuração e `.env`

Em vez de exportar variáveis, coloque-as num arquivo `.env`. Dois locais são carregados, nesta
precedência:

```
env do shell   >   ./.env (cwd)   >   ~/.code-context/.env (global)
```

O `~/.code-context/.env` **global** é carregado independente de onde você rode o `code-context` —
o melhor lugar para credenciais. Copie o [`.env.example`](.env.example) para começar:

```dotenv
# ~/.code-context/.env   (Windows: C:\Users\<voce>\.code-context\.env)
CODE_CONTEXT_ANALYSIS=bedrock
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=AKIA...
AWS_SECRET_ACCESS_KEY=...
# opcional:
# CODE_CONTEXT_ANALYSIS_MODEL=amazon.nova-lite-v1:0
# CODE_CONTEXT_ANALYSIS_INFERENCE=1
# MCP_INDEX_BUDGET=1.00
```

Como o `.env` global também é lido pelo `serve`, o enriquecimento funciona direto pelo servidor MCP
do editor — sem credenciais na config do launcher.

### Variáveis de ambiente

| Var | Padrão | Função |
|---|---|---|
| `MCP_SERVER_NAME` | `code-context` | Nome mostrado ao cliente MCP no handshake |
| `MCP_OUTPUT_CAP_LEVEL` | `economic` | Densidade da saída: `economic` → `ultra` |
| `MCP_TOOLS` | `core` | Ferramentas anunciadas na sessão de projeto. Escolha `core`, `full` ou uma lista de nomes separados por vírgula. |
| `MCP_EXEC` | — | `1` adiciona as tools opt-in `exec_command`/`write_stdin`/`list_sessions` POR CIMA das somente-leitura (nunca as substitui). Só em projetos confiáveis |
| `CODE_CONTEXT_EXPLORER_PROVIDER` / `_MODEL` / `_INFERENCE` | backend do enrich | Provider+modelo do sub-agente `agent_explore` (defina no painel). Limites: `MCP_EXPLORE_MAX_CALLS`/`_BUDGET`/`_TIMEOUT_MS` |
| `MCP_DATA_DIR` | `~/.code-context` | Local do índice + `.env` global |
| `MCP_MODEL_CACHE_DIR` | `~/.mcp/models` | Cache de modelos ONNX locais |
| `MCP_EMBEDDING_MODEL` | `Xenova/multilingual-e5-small` | Modelo de embedding local |
| `MCP_INDEX_BUDGET` | `1.00` | Teto padrão em USD para uma execução do `enrich` |
| `CODE_CONTEXT_ANALYSIS` | — | `bedrock` ou `mock` — habilita o provider do `enrich` |
| `CODE_CONTEXT_ANALYSIS_MODEL` | `amazon.titan-text-express-v1` | Id do modelo Bedrock |
| `CODE_CONTEXT_ANALYSIS_INFERENCE` | — | `1` → prefixa o inference-profile da região |
| `AWS_REGION` / `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_SESSION_TOKEN` | — | Credenciais Bedrock (ou use `~/.aws`, SSO, role da instância) |
| `MCP_INDEX_WORKER_URL` | — | Embeddings remotos opcionais (Cloudflare) em vez de locais |
| `QDRANT_URL` / `PINECONE_HOST`+`PINECONE_API_KEY` | — | Vector store remoto opcional |

---

## Configuração no editor (modo **agente** do Copilot)

O `serve` auto-detecta o projeto aberto pelos **roots de workspace do MCP** — então geralmente você
**não passa caminho**. Também não é preciso um `index` prévio: quando o índice está vazio o agente
pode chamar a ferramenta `reindex` (ou é só pedir "reindex"). Passe um caminho explícito só se o
seu editor não expõe roots.

> As ferramentas MCP só aparecem no modo **Agente** do Copilot Chat (não em Ask/Edit).

### VS Code — `.vscode/mcp.json` (commite para compartilhar com o repo)

```json
{
  "servers": {
    "code-context": {
      "command": "node",
      "args": ["/caminho/abs/para/code-context/dist/cli/index.js", "serve"],
      "env": { "MCP_SERVER_NAME": "code-context", "MCP_OUTPUT_CAP_LEVEL": "economic" }
    }
  }
}
```

### JetBrains (IntelliJ IDEA / PyCharm / WebStorm)

Ícone do Copilot na status bar → **Edit Settings** → **Model Context Protocol** → **Configure**
(abre o global `~/.config/github-copilot/intellij/mcp.json`). Tente **sem caminho** primeiro:

```json
{
  "servers": {
    "code-context": {
      "command": "node",
      "args": ["/caminho/abs/para/code-context/dist/cli/index.js", "serve"],
      "env": { "MCP_SERVER_NAME": "code-context" }
    }
  }
}
```

Se uma ferramenta reportar *"no workspace detected"* (alguns builds do Copilot no JetBrains ainda
não expõem roots), adicione o **caminho absoluto explícito** como último arg:
`"serve", "D:/caminho/abs/para/seu/repo"`.

---

## Skill do agente — fazer o Copilot usar

O servidor já entrega um guia de uso no handshake MCP (`instructions`), mas para o agente
*recorrer* a essas ferramentas, adicione **custom instructions** no repositório — a "skill" que o
Copilot honra no VS Code, JetBrains e github.com. O arquivo canônico é
`.github/copilot-instructions.md` (lido em toda request de chat/agente). Crie com um comando, de
dentro do seu repo:

```bash
code-context install                 # escreve <repo>/.github/copilot-instructions.md
code-context install --mcp --index   # …e .vscode/mcp.json + já constrói o índice (setup de uma vez)
code-context install --agents        # …e um AGENTS.md na raiz (padrão cross-agent)
# --force sobrescreve um arquivo existente; passe um caminho para mirar outro repo.
```

As instruções dizem ao agente para chamar `pack_context`/`search`/etc. para fundamentar o trabalho
antes de adivinhar ou ler arquivos inteiros. (Prefira `.github/copilot-instructions.md`; o
`AGENTS.md` é o padrão cross-tool emergente e coexiste com ele — o JetBrains também lê `AGENTS.md` /
`CLAUDE.md` aninhados via Settings → GitHub Copilot → Customizations.)

### Plan agent (VS Code, experimental)

Por padrão as tools MCP ficam disponíveis no **agent mode**, mas NÃO no **Plan agent** do VS Code (a
fase de pesquisa/planejamento do `/plan`). Para o plan agent pesquisar com o code-context, adicione
suas tools na setting experimental `github.copilot.chat.planAgent.additionalTools`. **O `code-context
install --mcp` já faz isso** — ele escreve/mescla o `.vscode/settings.json`:

```jsonc
// .vscode/settings.json  (workspace) — ou seu settings.json de USUÁRIO para todos os repos
{
  "github.copilot.chat.planAgent.additionalTools": ["code-context/*"]
}
```

O formato da referência é **`<server-key>/<tool>`**, ou **`<server-key>/*`** para todas as tools de um
servidor. O `<server-key>` é a chave no `.vscode/mcp.json` (aqui `code-context`). Para limitar em vez de
`*`, liste tools específicas, ex.: `"code-context/agent_explore"`, `"code-context/pack_context"`,
`"code-context/search"`. Digite `#` no Copilot Chat para ver os ids exatos das tools que seu VS Code
expõe. (A setting é experimental e só do VS Code; o agent mode não precisa de nada disso.)

---

## Ferramentas MCP

**Comece por aqui:** `pack_context` (digest denso de uma tacada), `get_project_pulse`,
`get_architecture`, `get_repo_map`.

| Grupo | Ferramentas |
|---|---|
| Orientação | `pack_context`, `get_project_pulse`, `get_project_overview`, `get_project_stats`, `get_architecture`, `get_repo_map` |
| Busca | `search`, `grep_code`, `search_by_kind`, `search_concepts`, `semantic_neighbors` |
| Documentação | `rag_search_docs`, `rag_read_doc`, `rag_doc_outline` |
| Arquivo / outline | `get_file_skeleton`, `get_file_structure`, `read_file`, `list_directory` |
| Símbolos | `find_references`, `get_symbol_body`, `get_class_members`, `get_hierarchy`, `find_implementations`, `prepare_edit` |
| Grafo | `get_dependencies`, `get_dependents` |
| Explorar | `agent_explore` / `agent_explore_result` — delega uma investigação ("ache/entenda/onde") a um SUB-AGENTE com modelo BARATO (definido no painel). Roda um loop somente-leitura sem limite de turnos e devolve um relatório markdown COMPLETO e sem cap (arquivos+linhas, símbolos, trechos, deps), pra o modelo caro não gastar token. Roda em BACKGROUND: o `agent_explore` devolve o relatório se terminar rápido, senão um job id — consulte com `agent_explore_result` (cada chamada faz long-poll abaixo do timeout do cliente) |
| Índice | `reindex` (disparado pelo agente: constrói/atualiza o índice pelo chat — sem terminal) |

Por padrão o `serve` expõe um **core enxuto** (16 tools) — o agente escolhe melhor num conjunto
pequeno. Use `MCP_TOOLS=full` para a tabela inteira, ou `MCP_TOOLS=search,read_file,…` para um subset.

**`exec` opcional** (desligado por padrão): `MCP_EXEC=1` (ou o toggle no painel) adiciona
`exec_command` / `write_stdin` / `list_sessions` — sessões de shell reais escopadas à raiz do projeto —
**por cima** das tools somente-leitura (elas sempre coexistem; o exec nunca as substitui). Use só em
projetos confiáveis.
A busca de código devolve Markdown. As ferramentas de documentação devolvem JSON com os dados da citação.

---

## Dados e armazenamento

```
~/.code-context/
├── index.db          # o índice SQLite (FTS + sqlite-vec + símbolos) de todos os projetos
└── .env              # config global opcional (lida por todo comando, inclusive serve)

~/.mcp/models/        # cache de modelos ONNX locais (embeddings + reranker)
```

Mude o diretório de dados com `MCP_DATA_DIR`. O índice é o único estado compartilhado — apagá-lo só
significa que o próximo `index` reconstrói do zero.

---

## Solução de problemas

| Sintoma | Causa / solução |
|---|---|
| **`serve` diz "no workspace detected"** | Seu editor não expôs os roots MCP — passe o caminho explícito do repo como último arg do `serve`. |
| **Ferramentas MCP não aparecem** | Você está em **Ask/Edit** do Copilot — troque o dropdown do chat para **Agent**. |
| **`enrich`: "requires @aws-sdk/client-bedrock-runtime"** | A dep opcional foi pulada — rode `pnpm install` (sem `--no-optional`). |
| **`enrich`: `CredentialsProviderError`** | Sem credenciais AWS — defina em `~/.code-context/.env`, no shell ou `~/.aws`. |
| **`enrich`: modelo "ValidationException / inference profile"** | O modelo precisa de um inference profile — use `--inference` ou o id completo `us.`/`eu.`/`apac.`. |
| **`pnpm install` → `ERR_PNPM_EPERM: unlink better_sqlite3.node` (Windows)** | Um `code-context serve` rodando (muitas vezes lançado pelo LSP do Copilot no IDE) segura o módulo nativo aberto. Pause/pare o Copilot (ou mate o `code-context serve` / `copilot-language-server`) e reinstale. |
| **`Cannot find module 'tslib'` do `@aws-sdk`** | O `.npmrc` `shamefully-hoist=true` precisa existir, e `tslib` é dep fixada — re-rode `pnpm install`. |
| **Mismatch de ABI / `NODE_MODULE_VERSION` do `better-sqlite3`** | Módulo nativo compilado p/ outro Node — `pnpm rebuild better-sqlite3` no Node 22. |
| **Embeddings travados em % baixa** | Rode `code-context index <repo>` no terminal (backfill com worker) e acompanhe `code-context status`. |

---

## Publicação e distribuição

O pacote está marcado como `"private": true` por segurança. Escolha um canal de distribuição:

### A. Tarball (mais simples — compartilhar um arquivo, sem registry)

```bash
pnpm build
npm pack                       # → code-context-0.1.0.tgz  (contém dist/ + templates/ + .env.example)

# na máquina de destino (Node 22+):
npm i -g ./code-context-0.1.0.tgz     # instala o bin `code-context` + recompila os módulos nativos
```

### B. Registry npm (público ou privado)

1. No `package.json`, remova `"private": true` (ou deixe `false`) e garanta uma allowlist de
   publicação + hook de build para só os artefatos compilados irem:

   ```jsonc
   {
     "files": ["dist", "templates", ".env.example", "README.md", "README.pt-BR.md"],
     "scripts": { "prepublishOnly": "pnpm build" }
   }
   ```

2. Publique:

   ```bash
   npm login                       # (ou defina //registry/:_authToken em ~/.npmrc p/ registry privado)
   npm publish                     # público
   npm publish --access public     # pacote escopado público (@escopo/code-context)
   ```

   Para um **registry privado** (Verdaccio, GitHub Packages, CodeArtifact, Artifactory), aponte
   `publishConfig.registry` no `package.json` (ou `~/.npmrc`) para ele e `npm publish`.

3. Os consumidores instalam o bin global:

   ```bash
   npm i -g code-context           # ou @escopo/code-context
   code-context index <repo>
   ```

### Notas de distribuição

- **Módulos nativos** (`better-sqlite3`, `onnxruntime-node`, `sqlite-vec`) recompilam no `install`
  do consumidor para a plataforma/ABI dele — não precisa enviar binários.
- **O AWS SDK** é opcional; quem nunca roda `enrich` pode instalar com `--no-optional`.
- **Versionamento** — use `npm version patch|minor|major` (cria tags + atualiza o `package.json`);
  o hook `prepublishOnly` garante `dist/` fresco a cada publicação.
- **No primeiro uso baixa** o modelo ONNX (~100 MB) para `~/.mcp/models` uma vez, a menos que o
  consumidor use `--no-embeddings` ou um backend de embeddings remoto.

---

Feito para manter o assistente fundamentado — indexe uma vez, sirva em todo lugar, enriqueça onde
compensa.
