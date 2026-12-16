# Arquitetura do Sinapsi

Sinapsi é um editor visual de **boards**: num canvas infinito convivem árvores de mapa mental e
elementos de diagrama técnico (componentes, zonas, notas, blocos de código, texto), ligados por
conexões livres. Uma IA (Claude) pode criar e alterar o board a partir de um pedido em linguagem
natural.

> **Mantenha este documento atualizado.** Toda mudança que altere algo descrito aqui (fluxo de
> dados, formato do board, banco, rotas, stores, IA, i18n, exportação…) deve atualizar este arquivo
> no mesmo commit.

## Visão geral

```
Navegador                                              Servidor (Next.js)
──────────────────────────────────────────             ─────────────────────────────────
MapList / BoardEditor (React, client)
        │  lê e altera
        ▼
useMaps (zustand) ── diff + debounce ── PUT/DELETE ──▶ /api/maps/[id]        ─┐
        │                                                                     ├─▶ lib/db.ts ─▶ data/db.json
        └─ diff por entidade ─▶ useHistory ── PUT ───▶ /api/maps/[id]/history ─┘
                                                        GET /api/maps (carga inicial)

useAI (zustand) ── POST (stream NDJSON) ──────────────▶ /api/ai ─▶ lib/ai/agent.ts ─▶ API da Anthropic
        ▲                                                  │
        └──── eventos "op" aplicados numa cópia (preview) ◀┘
```

- **Tudo é client-side** no editor: as páginas do servidor só montam os componentes client e
  definem o idioma. O estado vive em stores zustand no navegador.
- **O servidor é fino**: rotas de API que leem e gravam um arquivo JSON local e a rota da IA.
- Não há autenticação nem multiusuário: é um app local.

## Stack

| Peça | Uso |
| --- | --- |
| Next.js 16 (App Router, `cacheComponents`, Turbopack) | Rotas, páginas, API |
| React 19 | UI |
| TypeScript | Todo o código |
| Tailwind CSS 4 | Estilos; tema por atributo `data-theme` |
| zustand 5 | Estado (boards, histórico, IA, UI do editor, viewport) |
| next-intl 4 | Rotas por idioma e traduções |
| `@anthropic-ai/sdk` | Agente da IA (rota `/api/ai`) |
| `html-to-image` | Exportar PNG e imprimir |

O canvas é implementado no próprio projeto (`components/canvas`), sem biblioteca de grafos.

> Este Next.js tem mudanças incompatíveis com versões anteriores: antes de mexer em APIs do
> framework, consulte `node_modules/next/dist/docs/` (veja `AGENTS.md`).

## Estrutura de pastas

```
data/db.json                    banco de dados local (versionado no git)
docs/architecture.md            este documento
Dockerfile, compose.yaml        imagem de produção e execução em container (veja "Docker")
src/
  proxy.ts                      middleware do next-intl (redireciona para /<locale>)
  global.ts                     tipagem do next-intl (locales e mensagens)
  i18n/                         rotas, navegação, carga de traduções e os JSONs de tradução
  app/
    [locale]/layout.tsx         <html>, fontes, script de tema, provider de i18n
    [locale]/page.tsx           lista de boards (MapList)
    [locale]/map/[id]/page.tsx  editor (Editor → BoardEditor)
    [locale]/not-found.tsx      404 localizada; [...rest] encaminha URLs desconhecidas para ela
    api/maps/…                  CRUD dos boards e do histórico
    api/ai/route.ts             IA (stream)
    globals.css                 Tailwind, variáveis de tema, estilos do canvas
  components/
    MapList.tsx                 página inicial: criar, abrir, renomear, excluir, importar
    BoardCard.tsx, BoardPreview.tsx   cartão e miniatura (SVG) de cada board
    editor/                     Editor (carga), MindNodeView (tópico), MindEdges (ligações da árvore)
    diagram/                    BoardEditor (o editor), ShapeView, DiagramEdges, Palette, Inspector, RichText, BoardSearch, icons
    canvas/                     canvas genérico: viewport, pan/zoom, NodeFrame, MiniMap, ContextMenu, widgets
    ai/                         CommandBar (caixa da IA, ações rápidas do painel, barra de revisão), Markdown
    LocaleSwitcher, ThemeToggle, Flag, Loading
  lib/
    types.ts                    modelo de dados (MindMap, MindNode, DiagramShape, DiagramEdge, histórico)
    validate.ts                 validação estrutural (isMindMap, isMapHistory)
    store.ts                    store dos boards + sincronização com a API; store do editor de tópicos
    history.ts                  desfazer/refazer, gravado no banco
    db.ts                       banco JSON (somente servidor)
    layout.ts                   layout automático das árvores
    colors.ts, theme.ts         paleta dos ramos; tema claro/escuro
    export.ts                   exportar PNG/JSON, imprimir
    search.ts                   busca fuzzy client-side (usada pela busca do editor)
    richtext.ts                 texto rico das notas e do texto livre (Markdown leve ↔ HTML do editor)
    mindTemplates.ts            modelos de mapa mental do modal "novo" (árvores de tópicos traduzidas)
    diagram/                    catálogo de elementos, templates, geometria das conexões
    ai/                         protocolo, operações, agente (servidor) e cliente (navegador)
```

## Modelo de dados (`lib/types.ts`)

Um board é um `MindMap` (o nome é histórico: hoje todo board pode ter árvores e diagrama juntos).

```ts
MindMap {
  id, title?, kind?          // kind é legado ("mind" | "diagram")
  rootId                     // árvore principal (fallback do título); "" se não houver árvore
  nodes:  { [id]: MindNode }       // tópicos de todas as árvores
  shapes?: { [id]: DiagramShape }  // elementos de diagrama
  edges?:  { [id]: DiagramEdge }   // conexões entre quaisquer elementos
  createdAt, updatedAt
}
```

- **Tópicos (`MindNode`)** formam árvores por `parentId`/`children`. Um tópico sem pai é a raiz de
  uma árvore; um board pode ter várias. A posição **não** é guardada: vem do layout automático
  (`lib/layout.ts`) mais um `offset` opcional. Na raiz, o `offset` é a posição da árvore no board;
  num tópico filho, é um ajuste manual aplicado a toda a subárvore. `side` (esquerda/direita) só
  vale para filhos diretos da raiz. `collapsed` é preferência de visualização (não entra no
  histórico).
- **Elementos (`DiagramShape`)** têm posição explícita (`x`, `y` = canto superior esquerdo) e um
  `type` do catálogo (`lib/diagram/catalog.ts`). O catálogo define o tipo de desenho de cada um:
  `component`, `zone` (moldura com `w`/`h`), `note`, `code`, `text`; `tree` é só a entrada da
  paleta que cria uma árvore nova. Tipos desconhecidos viram um componente genérico.
  O `label` dos elementos (menos o bloco de código, cujo `label` é o nome do arquivo) é **texto
  rico** num subconjunto de Markdown (veja "Texto rico"), assim como o `text` dos tópicos e o
  `label` das conexões.
- **Conexões (`DiagramEdge`)** ligam dois ids quaisquer (elemento ou tópico), com rótulo,
  roteamento (`curved`/`straight`/`orthogonal`), estilo, setas, animação e cor. O caminho é
  calculado em `lib/diagram/geometry.ts` a partir das caixas renderizadas.

Toda validação de dados vindos de fora (API, importação, IA) passa por `lib/validate.ts`.

## Persistência

### Banco (`lib/db.ts`, somente servidor)

Um único arquivo, `data/db.json`, com três "tabelas":

```
{ "maps":    { [mapId]:  MapRow },      // o board sem os nodes
  "nodes":   { [nodeId]: NodeRow },     // tópicos de todos os boards, com mapId
  "history": { [mapId]:  MapHistory } } // pilhas de desfazer/refazer
```

- Os tópicos ficam numa tabela global, então **ids de tópico precisam ser únicos entre boards**
  (por isso a importação gera ids novos).
- Todo acesso passa por uma fila (`run`), então leituras e escritas concorrentes nunca se
  intercalam. `transaction` lê, aplica e grava; a gravação é atômica (arquivo temporário + `rename`).
- `saveMap` substitui o board inteiro (linha + todos os tópicos). `deleteMap` remove também o
  histórico. `saveHistory` ignora boards que não existem.
- O `data/db.json` é versionado no git (veja as regras de commit no `CLAUDE.md`).
- O caminho é relativo a `process.cwd()`; no container isso é `/app`, então o banco fica em
  `/app/data/db.json` (veja "Docker").

### Docker

- `next.config.ts` usa `output: "standalone"`: o build gera `.next/standalone/server.js` com só
  as dependências necessárias.
- `Dockerfile` (multi-stage, `node:24-alpine`): instala, builda e copia o standalone + `.next/static`
  + `public` para a imagem final, que roda `node server.js` como usuário `node` na porta 3000.
- `compose.yaml` monta a **pasta** `./data` do host em `/app/data` (bind mount), então os boards
  sobrevivem à remoção do container e continuam no `data/db.json` do repositório. Monta-se a pasta,
  não o arquivo, porque a gravação atômica cria um arquivo temporário e faz `rename` dentro dela.
- A `ANTHROPIC_API_KEY` vem do `.env.local` (opcional, via `env_file`).
- `.dockerignore` deixa de fora `data/`, `.env*`, `node_modules` e `.next`: nem o banco nem a
  chave entram na imagem.

### API

| Rota | Método | O que faz |
| --- | --- | --- |
| `/api/maps` | GET | Lista todos os boards (com tópicos) |
| `/api/maps/[id]` | PUT | Cria ou substitui um board (valida com `isMindMap`, o id precisa bater) |
| `/api/maps/[id]` | DELETE | Exclui o board e seu histórico |
| `/api/maps/[id]/history` | GET / PUT | Lê / grava o histórico do board (valida com `isMapHistory`) |
| `/api/ai` | POST | Executa a IA e responde em stream NDJSON |

As rotas GET chamam `connection()` para sempre ler o arquivo na hora (nunca pré-renderizar).

### Sincronização no navegador (`lib/store.ts`)

`useMaps` guarda **todos** os boards em memória. Na primeira montagem (`useMapsStatus`) eles são
carregados de `GET /api/maps`. Depois disso, uma assinatura da store compara cada estado com o
anterior: boards alterados entram numa fila e são enviados com `PUT` (ou `DELETE`) após 400 ms
sem mudanças. As requisições são encadeadas para chegar na ordem; falhas são reenviadas; ao
esconder ou fechar a aba, a fila é enviada na hora (`keepalive`). `saveNow()` força o envio e
resolve quando o servidor recebeu.

As ações da store (`addChild`, `addShape`, `addElements`, `moveBoard`, `deleteElements`, `replaceMap`,
`importMap`…) são funções puras sobre cópias: cada mudança gera um novo objeto de board, o que
alimenta tanto a sincronização quanto o histórico.

## Desfazer / refazer (`lib/history.ts`)

- **Gravação automática:** uma assinatura em `useMaps` compara o board anterior com o novo por
  entidade (tópicos, elementos, conexões e `title`/`rootId`) e registra só o que mudou, com o
  valor antes e depois (`HistoryEntry`).
- **Agrupamento:** tudo entre `beginStep` e `endStep` (um arraste, um redimensionamento) vira um
  passo; mudanças nas mesmas entidades com menos de 800 ms de intervalo (digitação, setas) também
  se juntam. Um passo que volta ao ponto de partida desaparece.
- **Aplicação:** desfazer grava os valores `before`; refazer, os `after`. Antes, confere se o board
  ainda está exatamente como o passo o deixou; se não estiver (ex.: editado em outra aba), descarta
  a pilha em vez de corromper o board.
- **Persistência:** o histórico de cada board é carregado do banco ao abrir o editor
  (`loadHistory`) e gravado com debounce em `/api/maps/[id]/history`. Só se grava o histórico de
  boards cujo histórico já foi lido, para nunca sobrescrever o que não foi carregado. Limite de 100
  passos por pilha (`HISTORY_LIMIT`).

## Editor

### Rotas e carga

`/[locale]/map/[id]` renderiza `Editor`, que espera a carga de `useMaps` e mostra `BoardEditor`
(com `key={mapId}`, para estado limpo a cada board). Com `cacheComponents`, a página inicial
continua montada (oculta) enquanto o editor está aberto; por isso o `MapList` reseta seu estado
antes de navegar.

### Canvas (`components/canvas`)

Canvas genérico, sem conhecimento de boards:

- `viewport.ts`: store do viewport (posição da origem na tela e zoom), animações, `fitBounds`,
  conversão tela → mundo. Exposto por `ViewportContext`. O zoom pela roda usa `zoomSmooth`: cada
  passo da roda acumula num zoom-alvo, e o viewport se aproxima dele quadro a quadro (em escala
  logarítmica), mantendo fixo o ponto sob o cursor.
- `PanZoomPane`: aplica a transformação ao conteúdo e trata gestos: o botão do meio do mouse move o
  canvas (de qualquer ponto, inclusive sobre nós; o autoscroll do navegador é bloqueado); o botão
  esquerdo arrastado no fundo desenha o retângulo de seleção (`onMarquee`, em coordenadas do mundo,
  a cada movimento e ao soltar), ou move o canvas quando não há `onMarquee` (apresentação, preview da
  IA); no toque, um dedo no fundo move o canvas. Também: roda/pinça para zoom, arrastar nós e cliques
  (com `additive` para Shift/⌘, e Ctrl fora do macOS, onde Ctrl+clique é clique direito; um menu de
  contexto aberto no meio do gesto o encerra). Nós são elementos com `data-node-id`.
- `NodeFrame` + `useMeasuredSizes`: posicionam cada nó em coordenadas do mundo e medem o tamanho
  renderizado com um único `ResizeObserver`.
- `MiniMap`, `ContextMenu` (navegável por teclado), `widgets` (`Background`, `Controls`, `Panel`). Os `Panel`s se sobrepõem (ex.: dropdowns da barra superior e o painel do item selecionado), então o último aberto ou clicado/focado fica à frente dos demais.

### `BoardEditor` (`components/diagram/BoardEditor.tsx`)

O componente central. Em resumo:

1. **Geometria:** `computeLayout(map, sizes)` posiciona os tópicos de todas as árvores; os
   elementos usam sua posição e o tamanho medido (ou estimado). Tudo vira um único mapa de caixas
   `boxes` (id → x, y, w, h), usado por conexões, seleção, minimapa, exportação e IA.
2. **Renderização:** zonas atrás (maiores primeiro), depois conexões, ligações das árvores,
   elementos e tópicos (`ShapeView`, `MindNodeView`, `DiagramEdges`, `MindEdges`).
3. **Interação:** seleção (tópicos usam `useEditor` em `store.ts`; elementos e conexões usam
   `useBoardUI`, local ao editor; os dois nunca ficam selecionados ao mesmo tempo), seleção múltipla
   (veja abaixo), arrastar com
   snap de 12 px, redimensionar zonas, criar conexões puxando as alças, `QuickAdd`, menu de
   contexto, paleta, inspector, copiar/colar, duplicar, atalhos de teclado.
   Um clique só seleciona. O painel do elemento (inspector, editor rico e ações rápidas da IA) abre
   pelo botãozinho que aparece no canto da caixa selecionada (tópico ou elemento); fica em
   `panelFor` e fecha quando a seleção muda (inclusive pelo clique direito, que só abre o menu).
   Conexões abrem o painel direto ao serem clicadas. O duplo clique é a edição rápida em texto
   simples: Enter salva e Shift+Enter quebra a linha (no bloco de código, Enter quebra e ⌘/Ctrl+Enter
   salva).
   **Seleção múltipla:** `useBoardUI.multi` guarda os ids (tópicos e elementos, nunca conexões)
   quando há dois ou mais; com um só, vale a seleção simples (`selectMany` decide). Entra pelo
   retângulo (pega o que ele toca; zonas só se ficarem inteiras dentro, pois o retângulo costuma
   começar dentro delas), por Shift/⌘+clique (alterna o item; Shift no retângulo soma) e por ⌘/Ctrl+A.
   O grupo ganha contorno `.multi-selected` e pode ser arrastado junto (elementos pela posição,
   tópicos pelo `offset`; zonas levam o que contêm; um tópico cujo ancestral também está no grupo é
   ignorado, pois já vai com a subárvore), movido pelas setas, excluído (um passo do histórico;
   confirma se apagar uma árvore inteira), copiado/colado e duplicado, e tem menu de contexto próprio
   (inclusive fixar no contexto da IA, que também recebe o grupo como seleção). Copiar/duplicar gera
   um `Snapshot` com os elementos, as subárvores dos tópicos e as conexões internas; ao colar
   (`addElements`, ids novos), cada tópico copiado vira a raiz de uma árvore nova.
4. **Modos:** apresentação (somente leitura, controles somem), tela cheia, minimapa. Os toggles
   Componentes (paleta), Grade (snap) e Minimapa sempre começam desligados ao abrir o editor.
5. **Barra de ferramentas:** busca, desfazer/refazer, renomear, reorganizar, expandir/recolher tudo,
   centralizar, atalhos, imprimir, exportar, IA.
6. **Expandir/recolher tudo:** `setCollapsedAll` (`store.ts`) muda o `collapsed` de todos os
   tópicos com filhos, no board inteiro (barra e menu do canvas) ou na subárvore de um tópico (menu
   do tópico: "Expandir/Recolher ramo inteiro"). Recolher mantém aberto o topo (cada raiz, ou o
   tópico), para que seus filhos diretos continuem visíveis; expandir remove a flag. Depois, a view
   se ajusta ao board (ou à subárvore) assim que o novo layout é medido, e um tópico selecionado que
   ficou oculto passa a seleção ao ramo recolhido que o contém.

### Texto rico

Todo texto do board (tópicos, notas, texto livre, nomes de componentes e zonas, rótulos de
conexões; não o bloco de código) é guardado num Markdown leve (`lib/richtext.ts`), então textos
antigos continuam válidos e a IA e a exportação seguem lendo texto:

- Inline: `**negrito**`, `_itálico_` (ou `*itálico*`), `~~tachado~~`, `` `código` ``,
  `[rótulo](url)` e escapes com `\`. Linhas: `- item` / `1. item`, com 2 espaços por nível; as
  outras linhas são linhas de texto, como nos labels simples.
- `parse` gera linhas com nós inline; `RichTextView` (`components/diagram/RichText.tsx`) as desenha na
  caixa (links abrem em nova aba e não selecionam a caixa; em fundos coloridos herdam a cor do
  texto). `plainText` tira a marcação para busca, título do board, menus, chips de contexto da IA e
  miniaturas.
- `RichTextEditor` (no inspector de tópicos, elementos e conexões; `compact` para nomes curtos) é um `contentEditable` sem bibliotecas: `toHtml` carrega o valor,
  `document.execCommand` aplica negrito/itálico/tachado/listas/links, e `fromDom` converte o DOM de
  volta em Markdown a cada edição. Código inline e links têm lógica própria; colar entra só como
  texto simples; URLs passam por `safeUrl` (só http(s), mailto, tel e links relativos; domínio sem esquema vira
  https). Atalhos: ⌘/Ctrl+B, I, ⇧X, E e K.

### Busca (`BoardSearch` + `lib/search.ts`)

A lupa da barra (ou ⌘/Ctrl+F, ou `/`) abre uma caixa que procura tópicos (texto) e elementos
(rótulo, `detail` e nome do tipo), inteiramente no navegador. `createSearchIndex` normaliza os
textos uma vez (sem acentos, minúsculas, guardando o mapa de índices para destacar o trecho
original) e pontua cada palavra da consulta, que precisa casar com algum campo (E lógico), pelo
melhor de: substring (bônus no início do texto/de palavra e palavra inteira), subsequência com
lacunas limitadas ("pgsql" → "PostgreSQL"; com 2 letras, só iniciais) e um erro de digitação
contra uma palavra (distância de edição ≤ 1, para palavras de 4+ letras). O título pesa mais que o
detalhe e o tipo. Navegar pelos resultados centraliza e contorna (`.search-hit`) cada um; um
tópico dentro de ramo recolhido mostra o ramo sem expandi-lo. Enter/clique seleciona o resultado,
expandindo os ramos acima dele (no preview da IA, só centraliza).

Templates de diagrama (`lib/diagram/templates.ts`) são instanciados na página inicial com
rótulos traduzidos e ids novos. Cada um pertence a uma categoria (`TEMPLATE_CATEGORIES`, as abas do
modal "novo"); nome e descrição ficam em `home.templates.<id>`, e rótulos começando com `@` em
`diagram.words`. Modelos de mapa mental (`lib/mindTemplates.ts`) descrevem árvores de tópicos cujos
textos ficam em `home.mindTemplates.<id>.topics.<chave>` (a raiz é `root`); `instantiateMindTemplate`
gera os nós com ids novos, alternando os filhos da raiz entre direita e esquerda, e
`createMap(título, árvore)` cria o board com essa árvore.

## IA

### Fluxo

1. O usuário escreve um pedido (opcionalmente com imagens) na `CommandBar`, ou escolhe uma ação
   rápida no painel do elemento selecionado.
2. `useAI.run` (`lib/ai/client.ts`) envia `POST /api/ai` com o board, as caixas renderizadas, a
   seleção, o contexto fixado (veja "Contexto da IA"), a área visível, o pedido, as imagens e o
   idioma (`AIRequest` em `lib/ai/protocol.ts`).
3. No servidor, `runBoardAgent` (`lib/ai/agent.ts`) descreve o board em texto (com ids curtos:
   `t…` tópicos, `s…` elementos, `e…` conexões) e roda um loop de até 8 turnos com o Claude, que
   altera o board por **ferramentas** (`add_topic`, `add_shape`, `connect`, `update`, `delete`,
   `rename_board`).
4. Cada chamada de ferramenta é convertida numa operação (`AIOp`, `lib/ai/ops.ts`) e aplicada pela
   mesma função `applyOp` numa cópia do board no servidor. Se falhar, o erro volta ao Claude para
   ele corrigir; se passar, a operação é emitida no stream.
5. O navegador aplica cada operação recebida com o mesmo `applyOp` sobre uma cópia (`preview`). O
   editor mostra a cópia em modo somente leitura, destacando o que foi adicionado ou alterado.
6. Ao final, a `ReviewBar` permite **aceitar** (`replaceMap(preview)`, que vira um passo do
   histórico e é sincronizado normalmente) ou **descartar**.

### Contexto da IA

O usuário pode fixar tópicos e elementos como **contexto da IA** (menu de contexto → "Adicionar ao
contexto da IA"), para usar uma parte do board como ponto de partida ou referência e gastar menos
tokens.

- **Estado:** `useAI.context` (`{ [mapId]: ids[] }`), só na sessão e fora do `MindMap`: não entra no
  banco, no histórico nem na exportação. Continua entre pedidos (para seguir editando a partir dali)
  e é limpo ao sair do editor. `contextOf` descarta ids que não existem mais no board.
- **Interface:** os elementos fixados ganham um contorno violeta (`.ai-pinned`). O botão IA mostra
  quantos são, e a `CommandBar` os lista como chips removíveis. O menu do canvas tem "Limpar contexto
  da IA".
- **Pedido:** `useAI.run` envia os ids em `AIRequest.context`. Com contexto, `describeBoard`
  (`lib/ai/agent.ts`) descreve só o recorte:
  - os elementos fixados, com a subárvore de um tópico e o que está dentro de uma zona;
  - os selecionados, sem subárvore;
  - o caminho até a raiz e a área da árvore, para os ramos;
  - as conexões que tocam o recorte, com a outra ponta resumida.

  O resto do board vira só uma contagem e as áreas ocupadas, para a IA não sobrepor nada. O system
  prompt explica esse modo num parágrafo fixo, para não invalidar o cache.

O stream é NDJSON: um `AIEvent` por linha (`op`, `message`, `error`, `done`). Erros da API são
convertidos em códigos (`auth`, `rate_limit`, `overloaded`…) traduzidos na interface. A chave da
API vem de `ANTHROPIC_API_KEY` (veja `.env.example`).

## Exportação, importação e impressão (`lib/export.ts`)

- **PNG:** renderiza o conteúdo do viewport dentro das caixas do board com `html-to-image`, no tema
  atual.
- **Imprimir:** renderiza no tema claro, ajusta numa página (orientação conforme o formato) e abre a
  impressão num iframe oculto.
- **JSON:** o board como está (`*.sinapsi.json`). Se o board tem histórico, o usuário pode marcar
  "Incluir histórico de edição": o arquivo leva um campo `history` (`MapHistory`) ao lado do board.
- **Importar (`MapList`):** valida com `isMindMap`; `importMap` cria o board com id novo e ids de
  tópico novos (inclusive os que só existem no histórico), remapeando conexões, `rootId` e o
  histórico. Se houver histórico válido, o board é salvo primeiro (`saveNow`) e depois o histórico
  é gravado (`importHistory`), porque o servidor não guarda histórico de board inexistente. Um
  histórico inválido é ignorado.

## Internacionalização

- Idiomas: `pt` (padrão), `en`, `it`, `fr`, `de` (`i18n/routing.ts`). Todas as rotas de página têm
  o prefixo do idioma; `proxy.ts` redireciona as demais (exceto `/api`, arquivos internos e arquivos
  com extensão).
- Traduções em `src/i18n/translations/<locale>.json`. O `pt.json` é a referência de tipos
  (`global.ts`), então **toda chave nova precisa existir nos cinco arquivos**.
- A IA responde e escreve rótulos no idioma do pedido; o idioma da interface é enviado como
  referência.

## Tema

Claro/escuro pelo atributo `data-theme` em `<html>`. Um script no `<head>` (`THEME_SCRIPT`) aplica
a escolha salva ou a do sistema antes da primeira pintura. As classes `dark:` do Tailwind seguem
esse atributo (`globals.css`), e cores usadas em SVG/JS vêm de variáveis CSS (`--canvas-*`,
`--surface`, `--ink`).
