# Avaliação do RAG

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
