# RAG de código e documentação

O `code-context` responde com evidências localizáveis. Um símbolo identifica arquivo e linha. Uma passagem identifica coleção, fonte, seção, âncora HTML ou página PDF, ID e hash. O cliente pode abrir o resultado e conferir o conteúdo usado como evidência.

## Caminho de uma consulta

```mermaid
flowchart LR
    CLI[CLI] --> U[Casos de uso]
    MCP[MCP stdio] --> U
    HTTP[Painel local] --> U
    U --> C[SearchCode]
    U --> D[QueryCollection]
    C --> F[Catálogo e SQLite FTS5]
    D --> F
    C --> S[SemanticIndex]
    D --> S
    S --> M[Porta de modelos]
    S --> G[Porta de gerações]
    G --> V[SQLite e sqlite-vec]
    F --> R[Fusão por RRF]
    V --> R
```

| Pasta em `src/` | Responsabilidade |
|---|---|
| `domain/code`, `domain/documentation`, `domain/retrieval` | Símbolos e passagens, divisão em seções, identidade de perfis, roteamento de consultas e fusão dos rankings. |
| `application/ports/interfaces` | Contratos de catálogo, coleta, persistência, inferência e expansão de consultas usados pelos casos de uso. |
| `application/code`, `application/documentation`, `application/retrieval` | Busca e ingestão, publicação de gerações, resolução de escopo e montagem de resultados. |
| `adapters/outbound` | Tree-sitter, sistema de arquivos, coleta HTTP, PDF e HTML, SQLite, extensão vetorial e provedores ONNX ou HTTP. |
| `adapters/inbound` | Comandos CLI, ferramentas MCP e rotas do painel. |
| `bootstrap` | Construção dos serviços e injeção das implementações dos contratos. |

As declarações de interfaces e tipos ficam no diretório `interfaces/` da área responsável. Utilitários puros ficam em `utils/`. Limites, configuração e referências fixas ficam em `constants/` da mesma área. O arquivo de cada classe contém seu comportamento. O limite de 600 linhas e a direção das dependências são verificados a cada `pnpm test`. [Regras de engenharia](../../AGENTS.md)

## Recuperação de código

O indexador estrutural lê o repositório e extrai arquivos, símbolos, assinaturas e dependências. A indexação vetorial representa o arquivo e cada símbolo com assinatura, janelas do corpo e, quando disponíveis, símbolos do mesmo grupo. A busca consulta cada tipo permitido antes de limitar o conjunto. O melhor vetor de cada símbolo participa uma vez por variante da consulta. O hash do arquivo protege a leitura durante uma atualização.

Em modo automático, o roteador dá prioridade lexical a identificadores e caminhos e usa o híbrido para perguntas. FTS5 fornece candidatos pelo catálogo e pelo conteúdo dos arquivos. A busca híbrida combina as posições lexicais e vetoriais por RRF e distribui as primeiras posições conceituais entre arquivos diferentes. O modo explícito pode ser `fts`, `vector` ou `hybrid`. Uma consulta vetorial com falha tenta FTS e registra a causa no diagnóstico.

O grafo de dependências é opcional, com `MCP_PIPELINES_GRAPH_EXPANSION=1`. HyDE acrescenta uma variante gerada por um endpoint compatível com chat completions quando `RAG_HYDE_ENDPOINT` e `RAG_HYDE_MODEL` estão definidos. `RAG_HYDE_API_KEY` é opcional. A consulta original continua participando da fusão.

## Documentação e escopo

Registre uma pasta, um arquivo ou um site com `docs add`. Markdown e HTML preservam a hierarquia de títulos e os blocos de código. TXT produz texto pesquisável. PDFs com camada de texto produzem passagens por página. A coleta web consulta `robots.txt`, segue links da mesma origem e aplica os limites de profundidade e páginas, inclusive em redirecionamentos. Uma falha de leitura ou coleta mantém a última revisão válida da fonte e grava o erro no status.

Uma passagem recebe ID determinístico por fonte, URI, página, âncora e posição dentro da seção. Editar o texto preserva a citação e atualiza o hash. Renomear uma âncora ou redistribuir um bloco entre partes de uma seção pode alterar a identidade. O mecanismo pode indexar a passagem inteira e fragmentos explicativos sob o mesmo ID. O número de vetores pode, portanto, ultrapassar o número de passagens.

A sessão de projeto resolve as coleções pelo vínculo com o projeto aberto. A sessão de coleção resolve apenas a coleção indicada. Pesquisa, navegação, leitura por ID e vizinhos usam esse mesmo escopo. O MCP exclusivo de documentação expõe três ferramentas.

| Ferramenta | Entrada e resultado |
|---|---|
| `rag_search_docs` | Aceita `query`, `collection`, `mode` e `limit`. Retorna `hits` com `id`, `uri`, `heading`, `anchor`, `page`, `hash` e `snippet`, além do diagnóstico. |
| `rag_read_doc` | Recebe `chunk_id` do resultado, `offset`, `limit` e até dois `neighbors` de cada lado. `next_offset` permite continuar a leitura. |
| `rag_doc_outline` | Sem argumentos lista as coleções acessíveis. Com `collection`, lista as fontes. Com `source_id`, lista seções paginadas. |
| `pack_context` | Na sessão de projeto, `sources: ["code","docs"]` reúne passagem citável e símbolos com arquivo e linha. A fonte padrão é `code`. |

## Gerações e modelos

A migração 2 acrescenta o catálogo documental e os controles de geração ao banco legado. A busca consegue consultar os vetores legados de código até que o projeto publique uma geração nova. Cada geração registra o perfil completo, a revisão da fonte, o manifesto dos itens esperados e a quantidade física de vetores. O perfil identifica provedor, modelo, revisão, dimensão e protocolo de entrada. E5 usa prefixos de consulta e passagem. Granite usa pooling CLS sobre a entrada sem prefixo. Ambos geram vetores normalizados de 384 dimensões no perfil local.

A reconstrução reaproveita vetores com chave e hash compatíveis quando o espaço de embeddings coincide. O SQLite grava em uma tabela vetorial própria da geração em construção. Uma transação confere revisão, contagem do catálogo e contagem física antes de publicar o novo ponteiro. A consulta usa o modelo da geração publicada. O modelo solicitado para a próxima geração aparece separadamente no status. Coletas concorrentes possuem tickets por fonte para impedir que uma leitura antiga substitua uma revisão mais recente.

No painel, abra **Projetos → Perfil de busca** para configurar o índice de código e **Documentação → Embeddings e reranking** para configurar a coleção selecionada. Salve o perfil e inicie a indexação na própria aba. O painel mostra o modelo publicado que está atendendo às consultas.

O modelo padrão é E5 multilíngue. O primeiro uso pode baixar os pesos. O cache local também permite trabalhar offline. Para Granite instalado em outra pasta, defina `MCP_GRANITE_MODEL_DIR`. Os perfis são configurados separadamente para projeto e coleção. O modo `openai` usa a chave `OPENAI_API_KEY` e o endpoint oficial de embeddings. Exemplo de configuração pela CLI para um projeto com `text-embedding-3-small`.

```sh
code-context profile . openai --model text-embedding-3-small --revision v1 --dimensions 1536
code-context index .
```

```sh
code-context docs profile manual granite
code-context docs index manual
code-context docs status manual
code-context profile . e5
code-context index .
```

Um provedor remoto deve aceitar um POST com `model` e `input`, devolvendo `data[{index,embedding}]`. Para reranking, o serviço recebe `model`, `query`, `documents` e `top_n` e devolve `results[{index}]` em ordem. O perfil armazena o nome da variável de ambiente que contém a credencial. Use a URL completa da rota. Este exemplo assume que um serviço compatível esteja rodando em loopback.

```sh
code-context docs profile manual remote --endpoint http://127.0.0.1:8080/v1/embeddings --model local-embed --revision v1 --dimensions 384 --protocol e5
code-context docs index manual
code-context docs search manual "Como citar uma passagem?"
```

O reranker começa desligado em código e documentação. Para ativar o cross-encoder local de código, use `code-context profile . e5 --reranker Xenova/bge-reranker-base`. Para um serviço remoto, acrescente `--reranker <modelo> --rerank-endpoint <url>` ao perfil. A troca apenas do reranker preserva o espaço vetorial.

### OpenRouter e outros provedores

O comando `probe` envia uma pergunta e duas passagens sintéticas sobre um cache e um botão. Ele mostra a passagem mais próxima no espaço de embeddings e a ordem devolvida pelo reranker. Cada etapa informa sua própria falha e o CLI sinaliza o erro ao processo chamador. O teste funciona sem projeto ou coleção.

```powershell
$perfil = @('openrouter', '--use-codestudio', '--model', 'nvidia/nemotron-3.5-embed-1b:free',
  '--revision', '20261021', '--dimensions', '2048', '--protocol', 'input-type',
  '--reranker', 'nvidia/nemotron-3.5-rerank-8b:free')
code-context probe @perfil
```

Em 26 de novembro de 2026, as três chamadas reais ao OpenRouter retornaram HTTP 200. Os vetores das passagens e da pergunta tiveram 2.048 dimensões. O embedding e o reranker colocaram a passagem sobre cache em primeiro. O provedor informou 101 tokens no total e US$ 0. O embedding anterior `nvidia/nemotron-3-embed-1b:free` retornou HTTP 410 na mesma data. [Embedding NVIDIA 3.5](https://openrouter.ai/nvidia/nemotron-3.5-embed-1b:free) · [Reranker NVIDIA 3.5](https://openrouter.ai/nvidia/nemotron-3.5-rerank-8b:free)

Para usar esse par no acervo escolhido, aplique os mesmos argumentos ao perfil. A indexação envia os trechos do projeto ou coleção ao serviço de embeddings. A busca semântica envia a pergunta e, com reranking ativo, também os textos candidatos ao reranker.

```powershell
code-context profile . @perfil
code-context index .
code-context docs profile manual @perfil
code-context docs index manual
code-context docs search manual "Como é feita a recuperação?" --mode hybrid
```

O perfil `openrouter` usa `OPENROUTER_API_KEY` por padrão. Com `--use-codestudio`, a aplicação consulta o provedor OpenRouter habilitado no catálogo local do CodeStudio em modo de leitura. O perfil guarda apenas a referência à conexão. O escopo dessa credencial são as rotas oficiais de embeddings e reranking do OpenRouter. Os IDs dos modelos são configuráveis. Omita `--reranker` para testar apenas os embeddings.

Para outro provedor, use `remote --base-url <url>`. A base recebe os sufixos `/embeddings` e `/rerank`. As opções `--endpoint` e `--rerank-endpoint` aceitam rotas completas. `--key-env` identifica a credencial compartilhada e `--rerank-key-env` permite uma credencial própria para o reranker. `--dimensions` deve corresponder ao vetor devolvido e `--revision` identifica a versão do espaço no índice local. O protocolo `plain` envia texto puro, `e5` acrescenta os prefixos textuais e `input-type` envia o campo `input_type` com `query` ou `passage`. [Formato dos embeddings](https://openrouter.ai/docs/api/api-reference/embeddings/create-embeddings) · [Formato do reranking](https://openrouter.ai/docs/api/api-reference/rerank/create-rerank)

## Operação

`code-context ui` abre o painel em loopback. Na aba **Documentação**, cadastre a fonte, selecione a coleção, indexe e consulte a cobertura. Uma pesquisa exibe a seção e a fonte. Clique no resultado para ler a passagem integral. `code-context docs status <coleção>` mostra também as fontes com erro. Para recuperar de uma desconexão, restabeleça o caminho ou site e execute novamente `docs index`.

Na busca híbrida de código, o reranker recebe o caminho dos arquivos e a assinatura e o comentário dos símbolos. Quando o índice encontra um vetor de corpo, o adaptador reconstrói a janela correspondente do projeto e verifica o hash do arquivo e o hash da entrada indexada antes de acrescentá-la. Símbolos sem janela verificável usam a assinatura e o comentário. O diagnóstico `rerankBodyCount` informa quantos candidatos receberam a janela. Com reranker remoto, esses trechos integram a requisição ao provedor configurado.

A comparação no código do mcp-indexer e no manual do CodeStudio registra E5, Granite e Nemotron 3.5 com e sem reranker remoto. A avaliação inicial da arquitetura mede também o tempo até uma edição aparecer. [Resultados e condições de medição](avaliacao.md)
