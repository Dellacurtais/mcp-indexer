# Avaliação do RAG

## Benchmark de modelos no mcp-indexer

Em 26 de novembro de 2026, o cliente MCP por stdio consultou o código da revisão `d876f67` (681 arquivos e 2.608 símbolos) e o manual de RAG do CodeStudio (21 documentos e 109 passagens). A mesma lista de 24 perguntas conceituais de código e 20 perguntas de documentação foi usada em todos os modos. O critério de código exigia o caminho exato nos dez resultados de `search` com todos os tipos. O de documentação exigia fonte e seção exatas nas cinco passagens de `rag_search_docs`. As citações foram conferidas por ID e hash.

| Busca | E5 local | Granite local | Nemotron 3.5 | Nemotron 3.5 com reranker |
|---|---:|---:|---:|---:|
| Código · lexical | 2/24 | 2/24 | 2/24 | 2/24 |
| Código · vetorial | 8/24 | 15/24 | **23/24** | **23/24** |
| Código · híbrida | 9/24 | 14/24 | **22/24** | 19/24 |
| Docs · lexical | 19/20 | 19/20 | 19/20 | 19/20 |
| Docs · vetorial | 16/20 | 19/20 | **20/20** | **20/20** |
| Docs · híbrida | 18/20 | 19/20 | **20/20** | **20/20** |

As metas eram de 90% em código (22/24) e 80% em documentação (16/20). O experimento usou `nvidia/nemotron-3.5-embed-1b:free` com 2.048 dimensões e, quando habilitado, `nvidia/nemotron-3.5-rerank-8b:free` no OpenRouter. O gabarito congelado tem SHA-256 `d790a60912e424a1a07ff90d710b2a29997155b1044ea87baac1355e1f1833ea`. O CSV registra a posição por pergunta e modo. Uma célula vazia indica que o alvo ficou fora do corte. [Posições das 44 perguntas](../../evals/rag/results/nemotron-3.5-2026-11-26.csv)

**Cobertura.** O provedor recusou 28 lotes de código com HTTP 422. O experimento publicou em um banco isolado os 5.815 de 6.961 itens com vetor confirmado (83,5%). O FTS cobriu os 681 arquivos. Havia vetores em 609 arquivos, inclusive nos 24 esperados. Nos controles com exatamente os mesmos itens vetoriais, o híbrido obteve 9/24 com E5 e 15/24 com Granite. O resultado de código do Nemotron descreve esse índice parcial. Em uso normal, a publicação de uma geração exige cobertura integral do manifesto. A documentação obteve os 538 vetores esperados nos três modelos.

**Reordenação.** Em código, o reranker recebeu 40 candidatos por pergunta e respondeu às 24 chamadas. Os 24 arquivos esperados estavam entre os candidatos. O texto enviado representava cada arquivo pelo caminho e cada símbolo pela assinatura e pelo comentário. Nas três regressões, a janela de corpo encontrada pelo vetor continha a implementação pedida. Ao priorizar caminhos distintos para montar o resultado público, `ProjectRefreshes` passou da 9ª para a 11ª posição, `searchOptions` da 5ª para a 14ª e `SearchCode` da 3ª para a 22ª. O código aplica o reranker no modo híbrido. Em documentação, o reranker recebeu título, seção e conteúdo da passagem no vetorial e no híbrido. No híbrido, a seção correta passou de 17/20 para 20/20 em primeiro lugar.

## Reranker de código com o trecho correspondente

Em 27 de novembro de 2026, repetimos as 24 perguntas de código pelo MCP via stdio, com o reranker `nvidia/nemotron-3.5-rerank-8b:free` no OpenRouter. Para cada símbolo com correspondência vetorial de corpo, a entrada passou a incluir a janela que produziu o match, junto da assinatura e do comentário. Cada arquivo continuou representado pelo caminho.

| Entrada da busca híbrida | Arquivo no top 10 | Arquivo em primeiro |
|---|---:|---:|
| Sem reranker | 22/24 | 10/24 |
| Reranker com assinatura e comentário | 19/24 | 5/24 |
| Reranker com assinatura, comentário e trecho correspondente | **24/24** | **17/24** |

| Pergunta e símbolo do arquivo esperado | Sem reranker | Com assinatura e comentário | Com trecho |
|---|---:|---:|---:|
| C04 · `ProjectRefreshes` | 9 | 11 | **1** |
| C17 · `searchOptions` | 5 | 14 | **3** |
| C21 · `SearchCode` | 3 | 22 | **1** |

As posições 11, 14 e 22 vieram da ordenação completa da rodada anterior, aplicando a mesma prioridade a caminhos distintos usada pelo MCP. C02 e C16, antes ausentes do top 10 nas duas condições, subiram para a sétima posição. [Posições e quantidade de trechos por pergunta](../../evals/rag/results/nemotron-3.5-corpo-2026-11-27.csv)

A comparação reutilizou o índice congelado de `d876f67` (5.815 de 6.961 vetores) e os embeddings reais das mesmas consultas. Conferimos a identidade e a ordem dos 40 candidatos de cada pergunta antes do reranking e validamos cada trecho contra o item indexado. Dos 960 candidatos, 463 receberam o trecho do corpo. As 24 chamadas de reranking retornaram HTTP 200, com 118.041 tokens informados pelo provedor. O p95 de 4,16 s mede a chamada ao reranker. Os resultados de documentação na tabela anterior são da rodada de 26 de novembro.

## Avaliação inicial da arquitetura

A avaliação compara o executável de `c8f343d` com o da nova arquitetura usando os mesmos 16 arquivos, extraídos daquela revisão por `git show`. O cliente MCP abre um processo por stdio e verifica os resultados públicos. A documentação usa os 109 trechos extraídos do diretório `docs/rag` do CodeStudio. As perguntas misturam inglês e português.

## Código

O acerto conceitual exige o arquivo esperado nos dez primeiros resultados de uma busca de símbolos. Para identificadores, o arquivo e o nome do símbolo devem coincidir. As 16 perguntas iniciais e os 15 identificadores serviram ao desenvolvimento. O conjunto reservado tem oito perguntas adicionais sobre o mesmo corpus e oito identificadores. Ele foi aplicado depois dos ajustes de recuperação.

| Conjunto e métrica | FTS antigo → novo | Vetorial antigo → novo | Híbrido antigo → novo |
|---|---|---|---|
| Conceituais iniciais, arquivo no top 10 | 8/16 → 7/16 | 16/16 → 16/16 | 16/16 → 16/16 |
| Identificadores iniciais, símbolo no top 10 | 15/15 → 15/15 | 15/15 → 15/15 | 15/15 → 15/15 |
| Conceituais reservadas, arquivo no top 10 | 2/8 → 3/8 | 7/8 → 8/8 | 7/8 → **8/8** |
| Conceituais reservadas, nDCG@10 | 0,096 → 0,148 | 0,464 → 0,744 | 0,627 → **0,744** |
| Identificadores reservados, símbolo no top 10 | 8/8 → 8/8 | 8/8 → 8/8 | 8/8 → 8/8 |

No híbrido, o nDCG@10 conceitual inicial foi de 0,784 para 0,804. Na busca exclusivamente vetorial inicial, passou de 0,903 para 0,804. O teste funcional de símbolos usa vetores bidimensionais controlados para isolar o caso de uma assinatura distante com corpo relevante. Ele verifica também que uma assinatura, um corpo e um grupo do mesmo símbolo produzem um único resultado.

## Documentação

O acerto exige a combinação de arquivo **e seção** entre as cinco primeiras passagens. O conjunto inicial tem dez perguntas sobre o uso das técnicas. O reservado tem oito perguntas adicionais, incluindo exemplos, proveniência, métricas de geração e execução local.

| Conjunto | FTS | Vetorial E5 | Híbrido |
|---|---:|---:|---:|
| Inicial, seção no top 5 | 7/10 | 8/10 | **8/10** |
| Reservado, seção no top 5 | 8/8 | 7/8 | **8/8** |
| Reservado, nDCG@5 | 0,806 | 0,875 | 0,908 |

Duas perguntas iniciais continuaram fora do top 5 híbrido. Uma pedia a evidência para citar a seção de origem e a outra, a regra de escolha entre busca lexical e híbrida. O reranker documental ficou desligado. Nos experimentos prévios do CodeStudio que motivaram esse padrão, o híbrido recuperou 79 de 96 passagens e o reranking recuperou 53 de 96. Esses dois números pertencem ao CodeStudio.

## Grafo, HyDE e reranking de código

A avaliação isolou cada opção sobre o mesmo híbrido e as 16 perguntas iniciais, com arquivos e símbolos disponíveis para permitir expansão por grafo. A inferência rodou em CPU. O HyDE usou um servidor HTTP em loopback com SmolLM2-135M-Instruct ONNX Q4, revisão `b8a5c0f183b78c55955a5364f610c36668b5e681`. O cross-encoder usou Xenova/bge-reranker-base. Cada linha representa uma execução.

| Configuração | Arquivo no top 10 | nDCG@10 | p95 |
|---|---:|---:|---:|
| Híbrido | 16/16 | 0,849 | 1.185 ms |
| Híbrido com grafo | 16/16 | 0,849 | 34 ms |
| Híbrido com HyDE | 16/16 | 0,758 | 1.089 ms |
| Híbrido com reranking | 16/16 | 0,807 | 5.055 ms |

O grafo forneceu dois vizinhos no corpus. HyDE gerou uma variante para cada uma das 16 perguntas. O processo carregou E5 na primeira configuração e manteve o modelo aquecido nas seguintes. Essa ordem afeta a comparação de latência entre linhas.

## Latência e atualização

No MCP com as perguntas conceituais reservadas, o p95 híbrido foi de 5.769 ms no executável antigo e 28 ms no novo. Na documentação reservada, o p95 foi de 18 ms no híbrido, 6 ms em FTS e 1.368 ms no vetor, incluindo a primeira chamada de inferência. O p95 de uma amostra de oito consultas coincide com sua observação mais lenta. Hardware, cache dos modelos e tamanho do corpus afetam a leitura desses números.

Em um teste em loopback, uma atualização documental ficou legível em **30 ms** após a edição e reindexação explícita. Uma edição de código passou a aparecer na sessão MCP já aberta em **2.269 ms**, incluindo o debounce de 1.500 ms do watcher. Cada teste registra a duração da própria execução.

## Cobertura operacional

Os testes exercitam banco novo, banco SQLite no esquema 1, leitura durante reconstrução, cancelamento, falha do modelo, rejeição de publicação incompleta, edições, exclusões, pasta desconectada, site fora do ar, bloqueio por robots e limites de coleta. CLI, painel e MCP usam as mesmas fontes. O teste com PDF lê uma página com texto. O teste misto exige citação da documentação e símbolo da implementação. Em Chrome headless, a busca no manual real retornou cinco resultados e o painel abriu o texto da passagem selecionada.

Uma cópia do índice produzido pelo executável antigo devolveu dez símbolos por busca vetorial antes da nova publicação. Após reindexar, a primeira geração nova também devolveu dez. O histórico do banco registrou as versões 1 e 2.

A troca local E5 → Granite foi exercitada com os pesos ONNX dos dois modelos. E5 continuou ativo após a configuração e uma nova geração Granite de 384 dimensões passou a responder depois da indexação. Os contratos HTTP foram testados em loopback. Os números de recuperação acima correspondem ao E5 e aos corpora descritos.

## Reproduzir

Depois de compilar o repositório, passe uma pasta de trabalho separada para cada instalação avaliada e a pasta real do manual do CodeStudio. As consultas, o ranking e a latência de cada pergunta ficam em JSON na pasta de trabalho.

```sh
pnpm build
pnpm check:architecture
pnpm test
node scripts/rag-eval.mjs . .bench/code code
node scripts/rag-eval.mjs . .bench/code code --holdout
node scripts/rag-eval.mjs . .bench/docs docs /caminho/para/CodeStudio/docs/rag
node scripts/rag-eval.mjs . .bench/docs docs /caminho/para/CodeStudio/docs/rag --holdout
node scripts/rag-experiments.mjs .bench/code /caminho/para/SmolLM2-135M-Instruct-ONNX
```

Para comparar a revisão anterior, compile `c8f343d` em outro checkout e passe a pasta dele no primeiro argumento do avaliador de código. [Perguntas e resultados por consulta](../../evals/rag/)
