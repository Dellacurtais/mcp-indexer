# Regras de engenharia do mcp-indexer

Estas regras valem em todo o repositório, inclusive durante a reescrita de arquivos legados. O comando público do pacote é `code-context`.

## Arquitetura hexagonal

- Organize o TypeScript por responsabilidade e por área, como código, documentação e recuperação semântica.
- Coloque entidades, regras e transformações de domínio em `src/domain/<área>/`. O domínio depende apenas do próprio domínio.
- Coloque casos de uso em `src/application/<área>/` e contratos de entrada e saída em `src/application/ports/interfaces/`. A aplicação depende do domínio e dos contratos.
- Implemente integrações em `src/adapters/outbound/`. SQLite, sistemas de arquivos, coleta HTTP e provedores de modelos pertencem a essa camada.
- CLI, MCP e painel são adaptadores de entrada em `src/adapters/inbound/`. Eles chamam os mesmos casos de uso. Conecte implementações concretas em `src/bootstrap/`.
- Use classes TypeScript com uma responsabilidade clara para serviços, casos de uso e adaptadores. Injete dependências pelo construtor, usando contratos na fronteira da aplicação.

## Interfaces, utilitários e constantes

- Declare interfaces, DTOs, tipos nomeados e formatos de linhas do banco em uma pasta `interfaces/` da área que os possui. Importe contratos com `import type` quando usados apenas como tipos.
- Mantenha funções utilitárias em arquivos dentro de `utils/` na área proprietária. Use nomes que descrevam sua função. Métodos que operam sobre o estado e as invariantes da classe pertencem à classe.
- Um arquivo de classe contém a implementação da classe. Extraia para as pastas acima qualquer interface, tipo nomeado ou função utilitária de módulo que apareça junto dela.
- Por exemplo, o adaptador SQLite importa `StoredGeneration` de `interfaces/stored-generation.ts` e `generationTable` de `utils/generation-table.ts`. Essa organização vale mesmo para contratos e funções usados por uma única classe.

- Declare constantes de módulo em `constants/` da área proprietária. Separe limites, padrões de configuração, expressões regulares, esquemas estáticos e referências fixas a dependências. Importe esses valores na classe ou no caso de uso que os consome.
- Em `adapters/outbound/sources/`, a referência `robotsParser`, o identificador do coletor e os limites de coleta ficam em `constants/web-source.ts`. O contrato de leitura das regras fica em `interfaces/robots-policy.ts` e as operações de HTTP em `utils/web-source.ts`.
- Leve para `constants/` também os limites fixos declarados dentro de métodos. Use variáveis locais para valores calculados em cada chamada. Mantenha sessões, conexões e registros de handlers junto ao componente que gerencia seu ciclo de vida.

## CLI e MCP

- Os handlers em `adapters/inbound/cli/` e `adapters/inbound/mcp/` recebem argumentos, chamam portas e apresentam resultados. Coloque contratos de aplicação em `application/ports/interfaces/` e esquemas de ferramentas em `constants/` da área.
- Componha o CLI em `bootstrap/cli/` e as sessões MCP em `bootstrap/mcp/`. A entrada pública `src/cli/index.ts` conecta o programa aos serviços. Injete no contexto MCP apenas operações de aplicação. SQLite, arquivos, subprocessos e provedores ficam nos adaptadores de saída.
- Reutilize `SearchCode`, `IndexCode`, `ProjectIndexRuns`, `ManageCollections` e `QueryCollection`. Filtros de linguagem, escolha de candidatos, limites, concorrência e escopo pertencem à aplicação. A indexação do CLI aguarda a conclusão e a tool `reindex` responde em segundo plano.
- Execute `pnpm check:architecture` e os testes de CLI e MCP por stdio ao modificar essas fronteiras. A verificação alcança imports estáticos, dinâmicos e de tipos nos handlers e nos seus módulos auxiliares.

## Painel local

- Escreva o código executável de `src/` em TypeScript. O navegador inicia em `src/adapters/inbound/dashboard/browser/main.ts`. Organize cada aba em sua pasta de funcionalidade e mantenha a navegação em `browser/navigation/`.
- Coloque contratos HTTP compartilhados com as rotas em `dashboard/routes/interfaces/`. Coloque tipos de estado, auxiliares e valores fixos de cada funcionalidade nas respectivas pastas `interfaces/`, `utils/` e `constants/`. Importe os tipos de domínio e os contratos HTTP com `import type`.
- Mantenha HTML, CSS e recursos estáticos em `dashboard/public/`. O navegador carrega os módulos ES compilados de `dist/adapters/inbound/dashboard/browser/`. Preserve o carregamento pelo comando instalado `code-context ui`.
- Todas as rotas do painel ficam em `dashboard/routes/`. Elas tratam métodos, parâmetros, corpo, origem, status e serialização HTTP, inclusive eventos SSE. Injete portas de entrada de `application/ports/interfaces/`. Faça a composição em `bootstrap/dashboard-services.ts` e `bootstrap/provider-services.ts`.
- Projetos, indexação, busca, coleções e histórico do Explorer têm casos de uso em `application/`. A aplicação controla o ciclo das execuções, o histórico de progresso, o escopo das coleções e os limites de consulta. Coloque o acesso ao SQLite, a resolução de diretórios e a execução do processo de indexação em `adapters/outbound/`. Mantenha conexões abertas apenas durante a operação que precisa delas.
- O painel, o CLI e o MCP reutilizam os motores de busca. O painel e o CLI compartilham a administração de coleções e o fluxo OAuth. Mantenha as integrações Bedrock e GitHub e a persistência das credenciais nos adaptadores de saída.
- Ao mudar as abas, execute também `pnpm test:dashboard:browser`. Use `pnpm exec playwright-core install chromium` para instalar o navegador de teste ou indique um Chrome local com `DASHBOARD_CHROME_EXECUTABLE`.

## Tamanho e manutenção

- Procure manter cada arquivo de código-fonte abaixo de **500 linhas físicas**. Ao se aproximar de 500, divida por responsabilidade. **600 linhas físicas é o máximo por arquivo**.
- Evite arquivos que concentrem responsabilidades de vários componentes. Preserve a legibilidade, nomes descritivos e formatação normal ao dividir um arquivo.
- Refaça o código legado na camada apropriada e atualize os consumidores até os pontos de entrada públicos. Preserve os contratos públicos documentados e a leitura de índices anteriores.
- Antes de concluir uma mudança, execute `pnpm check:architecture`, `pnpm typecheck` e `pnpm test`. A verificação estrutural confere o limite por arquivo, a localização de interfaces e constantes, funções ou estado de módulo ao lado de classes e a direção das dependências do domínio e da aplicação.
