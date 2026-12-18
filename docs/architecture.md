# Arquitetura do Sinapsi

Sinapsi é um editor visual de **boards**: num canvas infinito, tudo é um **nó** — tópicos de mapa
mental e elementos de diagrama técnico (componentes, zonas, notas, blocos de código, texto) — e
qualquer nó pode ser pai de qualquer outro, misturando mapa mental e diagrama à vontade, além de
conexões livres entre eles. Uma IA (Claude) pode criar e alterar o board a partir de um pedido em linguagem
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
    diagram/                    BoardEditor (o editor), ShapeView, DiagramEdges, Palette, Inspector, RichText, BoardSearch, BoardSwitcher
    icons/                      ícones e emojis, num lugar só (veja "Ícones")
    canvas/                     canvas genérico: viewport, pan/zoom, NodeFrame, ResizeHandles, MiniMap, ContextMenu, widgets
    ai/                         CommandBar (caixa da IA, ações rápidas do painel, barra de revisão), Markdown
    LocaleSwitcher, ThemeToggle, Flag, Loading
  lib/
    types.ts                    modelo de dados (MindMap, BoardNode, DiagramEdge, histórico)
    nodes.ts                    funções puras sobre nós (tamanho estimado, anexar, mover, remover), usadas pelo store e pela IA
    migrate.ts                  conversão de boards e históricos do formato antigo (tópicos + shapes separados)
    validate.ts                 validação estrutural (parseBoard, parseHistory, isMindMap, isMapHistory)
    store.ts                    store dos boards + sincronização com a API; store da seleção de nós
    history.ts                  desfazer/refazer, gravado no banco
    db.ts                       banco JSON (somente servidor)
    layout.ts                   posição de cada nó: raízes livres, descendentes em árvore
    colors.ts, theme.ts         paleta dos ramos; tema claro/escuro
    export.ts                   exportar PNG/JSON, imprimir
    search.ts                   busca fuzzy client-side (usada pela busca do editor)
    clipboard.ts                copiar/colar elementos pelo clipboard do sistema (entre abas e boards)
    richtext.ts                 texto rico das notas e do texto livre (Markdown leve ↔ HTML do editor)
    mindTemplates.ts            modelos de mapa mental do modal "novo" (árvores de tópicos traduzidas)
    diagram/                    tipos de nó (catalog), presets (tipos antigos), templates, geometria das conexões
    ai/                         protocolo, operações, agente (servidor) e cliente (navegador)
```

## Modelo de dados (`lib/types.ts`)

Um board é um `MindMap` (o nome é histórico). **Todo elemento do board é um nó (`BoardNode`)**:
tópicos de mapa mental e elementos de diagrama têm o mesmo formato e vivem na mesma tabela.

```ts
MindMap {
  id, title?
  rootId                     // tópico raiz principal (fallback do título); "" se não houver
  nodes:  { [id]: BoardNode }      // todos os elementos do board
  edges?: { [id]: DiagramEdge }    // conexões entre quaisquer nós
  createdAt, updatedAt, position?
}

BoardNode {
  id, type                   // "topic", "component", "zone", "note", "code" ou "text"
  text                       // texto rico; num bloco de código, o nome do arquivo
  detail?                    // linha secundária de componente/zona, ou o código do bloco de código
  parentId, children         // árvore: qualquer nó pode ser pai de qualquer nó (menos zonas como filhas)
  side?                      // lado (esquerda/direita) dos filhos diretos de uma raiz; um filho novo vai para a direita
  x?, y?                     // só raízes: posição no board (centro de um tópico; canto superior esquerdo dos demais)
  offset?                    // só filhos: ajuste manual sobre o layout, aplicado à subárvore
  w?, h?                     // zonas: tamanho; demais nós (inclusive tópicos): largura e altura mínima (opcionais)
  color?                     // cor principal (ícone do componente, moldura da zona, papel da nota…)
  icon?                      // ícone: nome de um glifo ou um emoji (components/icons); opcional nos tópicos
  bg?                        // componentes, zonas e tópicos: fundo
  iconBg?                    // componentes: fundo do quadrado do ícone
  fill?, ink?, border?       // só tópicos: caixa preenchida ("solid") ou contorno ("outline"), cor do texto, cor do contorno
  collapsed?
}
```

- **Raízes e árvores.** Um nó sem pai é uma raiz, posicionada livremente (`x`/`y`). Seus descendentes,
  de qualquer tipo, são posicionados pelo layout automático (`lib/layout.ts`) como uma árvore de
  mapa mental, ramos à esquerda e à direita, cada um com o tamanho medido da sua caixa. Um filho
  novo de uma raiz vai sempre para a direita (`addNodeIn`/`moveNodeIn` em `lib/nodes.ts`); só fica
  à esquerda com `side: "left"` explícito (IA, modelos). A ligação pai–filho (`branchPath` em
  `lib/diagram/geometry.ts`, usada por `MindEdges` e pela miniatura) sai dos lados que se encaram
  nas posições finais das caixas: se o filho foi arrastado para cima ou para baixo do pai (as
  larguras se sobrepõem), liga em cima/embaixo; senão, à esquerda/direita, conforme o lado em que
  ele está. Assim um
  mapa mental pode sair de um componente, e um tópico pode ter notas, blocos de código ou
  componentes como filhos. Zonas nunca são filhas (`attachError` em `lib/nodes.ts` também impede
  ciclos). `collapsed` esconde os filhos e é preferência de visualização (não entra no histórico).
- **Tipos.** Há só seis tipos (`NODE_TYPES` em `lib/diagram/catalog.ts`), que definem como o nó é
  desenhado (`shapeDef(type).kind`): `topic`, `component`, `zone` (moldura com `w`/`h`), `note`,
  `code` e `text`. **Componentes e zonas são genéricos**: não há um tipo por coisa (servidor, banco,
  usuário…); cada nó escolhe o seu ícone (`icon`: um glifo de `ICON_NAMES` ou um emoji, veja "Ícones"), as suas cores
  (`color` para o ícone, `iconBg`, `bg`). Sem valor próprio vale o
  padrão do tipo (`iconOf`, `colorOf`). Com `bg` próprio, o texto do card fica escuro ou claro
  conforme a luminância do fundo (`isDark` em `lib/colors.ts`), em qualquer tema. Tipos
  desconhecidos são desenhados como componente. Trocar o `type` converte o nó mantendo id, texto,
  ícone, filhos e conexões (tamanho e fundos voltam ao padrão do novo tipo).
- **Tamanho.** Todo nó pode ter tamanho próprio. Numa zona, `w`/`h` são o tamanho exato (sempre
  presentes). Nos demais tipos (tópico, componente, nota, código, texto) ambos são opcionais: `w` é a
  largura e `h` a altura mínima, e o conteúdo ainda pode crescer além dela; sem eles vale o tamanho
  padrão do tipo (componente 128 de largura, nota 208, código 340, tópico e texto pelo texto) e a
  altura do conteúdo. `estimateSize` (`lib/nodes.ts`) já considera `w`/`h`, e `MIN_SIZE`
  (`lib/diagram/catalog.ts`) dá o menor tamanho de cada tipo.
- **Presets (`lib/diagram/presets.ts`).** Os antigos tipos por coisa (`database`, `server`, `vpc`…)
  viraram presets: ícone, cor, se é zona e um nome traduzido (`diagram.shapes.<id>`). Não são
  oferecidos como tipos: servem só para converter boards antigos (veja "Formato antigo"), para os
  templates e como palavras de busca no seletor de ícones ("banco de dados" acha `database`).
- **Cor.** A cor de um tópico é herdada pelo seu ramo; a de um elemento é só a sua aparência. Os
  filhos diretos de uma raiz recebem as cores de ramo (`BRANCH_COLORS`).
- **Aparência do tópico.** Por padrão a raiz e os seus filhos diretos são caixas preenchidas com a
  cor do ramo (texto branco) e os níveis abaixo só têm o contorno nessa cor. Cada tópico pode ter a
  sua própria aparência, **nunca herdada**: `fill` (preenchido ou contorno), `bg` (fundo), `ink`
  (texto) e `border` (contorno), editados no `NodeInspector` (o padrão do nível não é gravado).
  `topicLook` (`lib/colors.ts`) resolve cada um com o padrão da profundidade e é usado pelo
  `MindNodeView`, pela miniatura/minimapa (`BoardScene`) e pelo inspector; com `bg` próprio e sem
  `ink`, o texto segue a luminância do fundo. Toda caixa de tópico tem borda de 2px (transparente
  sem contorno), então o tamanho não muda com a aparência. Converter o nó para outro tipo descarta
  esses campos (`fitToType` na IA, `convertNode` no editor).
- O `text` de todos os nós (menos o nome do arquivo de um bloco de código) é **texto rico** num
  subconjunto de Markdown (veja "Texto rico"), assim como o `label` das conexões.
- **Conexões (`DiagramEdge`)** ligam dois nós quaisquer, com rótulo, roteamento
  (`curved`/`straight`/`orthogonal`), estilo, setas, animação e cor. O caminho é calculado em
  `lib/diagram/geometry.ts` a partir das caixas renderizadas. A ligação pai–filho já é desenhada
  pela árvore (`MindEdges`); conexões são para as outras relações.

Toda validação de dados vindos de fora (API, importação, IA) passa por `lib/validate.ts`.

### Formato antigo (`lib/migrate.ts`)

Antes, os tópicos (`MindNode`, sem `type`, com a posição da raiz no `offset`, que era o seu centro)
ficavam em `nodes` e os elementos de diagrama (`DiagramShape`, com `label` e `x`/`y`) em
`map.shapes`; havia também `kind` ("mind" | "diagram"). `migrateMap`, `migrateHistory` e
`migrateNode`/`migrateShape` convertem isso **por entidade**, de forma pura e idempotente: o
`offset` de uma raiz vira `x`/`y` (o centro continua sendo o centro, sem precisar de medidas), o
`label` vira `text`, e as shapes entram em `nodes`. Um elemento cujo `type` é um preset
(`isLegacyNode`) vira `component` ou `zone`, com o ícone do preset em `icon` (esses elementos
sempre mostravam o ícone do tipo) e a cor do preset em `color`, se o nó não tinha uma própria. O mesmo valor antigo sempre vira o mesmo valor
novo, então um board e os passos de histórico que o tocam continuam batendo. A conversão roda em
toda entrada de dados: ao carregar o banco, nas rotas `PUT` (`parseBoard`/`parseHistory`), ao ler o
histórico no navegador e ao importar arquivos.

## Persistência

### Banco (`lib/db.ts`, somente servidor)

Um único arquivo, `data/db.json`, com três "tabelas":

```
{ "maps":    { [mapId]:  MapRow },      // o board sem os nodes
  "nodes":   { [nodeId]: NodeRow },     // nós de todos os boards, com mapId
  "history": { [mapId]:  MapHistory } } // pilhas de desfazer/refazer
```

- Os nós ficam numa tabela global, então **ids de nó precisam ser únicos entre boards** (por isso a
  importação gera ids novos para todos os nós, inclusive os que só existem no histórico).
- `load` converte um arquivo no formato antigo (veja "Formato antigo") só em memória: as `shapes` de
  cada board vão para a tabela `nodes`, e o histórico é convertido. Ler nunca regrava o arquivo; a
  primeira escrita (`transaction`) o grava já convertido.
- Todo acesso passa por uma fila (`run`), então leituras e escritas concorrentes nunca se
  intercalam. `transaction` lê, aplica e grava; a gravação é atômica (arquivo temporário + `rename`).
- `saveMap` substitui o board inteiro (linha + todos os nós). `deleteMap` remove também o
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
| `/api/maps` | GET | Lista todos os boards (com seus nós) |
| `/api/maps/[id]` | PUT | Cria ou substitui um board (`parseBoard`: aceita e converte o formato antigo; o id precisa bater) |
| `/api/maps/[id]` | DELETE | Exclui o board e seu histórico |
| `/api/maps/[id]/history` | GET / PUT | Lê / grava o histórico do board (`parseHistory` no PUT) |
| `/api/ai` | POST | Executa a IA e responde em stream NDJSON |

As rotas GET chamam `connection()` para sempre ler o arquivo na hora (nunca pré-renderizar).

### Sincronização no navegador (`lib/store.ts`)

`useMaps` guarda **todos** os boards em memória. Na primeira montagem (`useMapsStatus`) eles são
carregados de `GET /api/maps`. Depois disso, uma assinatura da store compara cada estado com o
anterior: boards alterados entram numa fila e são enviados com `PUT` (ou `DELETE`) após 400 ms
sem mudanças. As requisições são encadeadas para chegar na ordem; falhas são reenviadas; ao
esconder ou fechar a aba, a fila é enviada na hora (`keepalive`). `saveNow()` força o envio e
resolve quando o servidor recebeu.

As ações da store (`addNode`, `addChild`, `addSibling`, `updateNode`, `setParent`, `addElements`,
`moveBoard`, `deleteElements`, `replaceMap`, `importMap`…) são funções puras sobre cópias (com os
helpers de `lib/nodes.ts`): cada mudança gera um novo objeto de board, o que alimenta tanto a
sincronização quanto o histórico. Toda mudança recalcula o `rootId` (`primaryRoot`): ele só aponta
para um tópico raiz, nunca para um elemento solto. `updateNode` remove as chaves passadas como
`undefined`, para o board ficar igual ao JSON gravado.

## Desfazer / refazer (`lib/history.ts`)

- **Gravação automática:** uma assinatura em `useMaps` compara o board anterior com o novo por
  entidade (nós, conexões e `title`/`rootId`) e registra só o que mudou, com o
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
  canvas (de qualquer ponto, inclusive sobre nós; o autoscroll do navegador é bloqueado), e um
  clique do meio sem arrastar sobre um nó chama `onNodeMiddleClick`; o botão
  esquerdo arrastado no fundo desenha o retângulo de seleção (`onMarquee`, em coordenadas do mundo,
  a cada movimento e ao soltar), ou move o canvas quando não há `onMarquee` (apresentação, preview da
  IA); no toque, um dedo no fundo move o canvas. Também: roda/pinça para zoom, arrastar nós e cliques
  (com `additive` para Shift/⌘, e Ctrl fora do macOS, onde Ctrl+clique é clique direito; um menu de
  contexto aberto no meio do gesto o encerra). Nós são elementos com `data-node-id`.
- `NodeFrame` + `useMeasuredSizes`: posicionam cada nó em coordenadas do mundo e medem o tamanho
  renderizado com um único `ResizeObserver`.
- `PanZoomPane` também define a variável CSS `--zoom` no conteúdo, para elementos que mantêm o tamanho
  na tela em qualquer zoom (`calc(10px / var(--zoom))`, como as alças de `ResizeHandles`).
- `MiniMap`, `ContextMenu` (navegável por teclado), `widgets` (`Background`, `Controls`, `Panel`). Os `Panel`s se sobrepõem (ex.: dropdowns da barra superior e o painel do item selecionado), então o último aberto ou clicado/focado fica à frente dos demais.

### `BoardEditor` (`components/diagram/BoardEditor.tsx`)

O componente central. Em resumo:

1. **Geometria:** `computeLayout(map, sizes)` dá a caixa de cada nó visível: as raízes pela sua
   posição, os descendentes pela árvore, todos com o tamanho medido (ou estimado, `estimateSize`;
   zonas usam `w`/`h`). Tudo vira um único mapa de caixas `boxes` (id → x, y, w, h), usado por
   conexões, seleção, minimapa, exportação e IA.
2. **Renderização:** zonas atrás (maiores primeiro; a caixa inteira da zona é clicável, como um
   fundo: um clique onde não há outro elemento por cima seleciona/arrasta a zona), depois conexões, ligações das árvores,
   elementos e tópicos (`ShapeView`, `MindNodeView`, `DiagramEdges`, `MindEdges`). Um elemento com
   filhos ganha o botão de recolher/expandir (tópicos têm o seu).
3. **Interação:** seleção (um nó de qualquer tipo fica em `useEditor`, em `store.ts`; conexões e a
   seleção múltipla ficam em `useBoardUI`, local ao editor; nunca juntos), seleção múltipla (veja
   abaixo), arrastar com snap de 12 px (uma raiz move a árvore e, se for zona, as raízes dentro dela;
   um filho muda o seu `offset`), redimensionar qualquer nó, criar conexões puxando as alças, `QuickAdd`,
   menu de contexto, paleta (os seis tipos), inspector, copiar/colar, duplicar, atalhos de teclado.
   O inspector de componentes e zonas tem o seletor de ícones com busca e as cores (paleta, cor
   livre pelo seletor nativo e "auto"); o de todos os nós (inclusive tópicos) tem largura e altura
   (vazio = automático; numa zona, vazio mantém o valor).
   **Redimensionar:** o nó selecionado (só com seleção simples e fora da apresentação/preview) mostra
   8 alças (`ResizeHandles`, `components/canvas`): os cantos mudam largura e altura, os lados (faixas
   ao longo de cada borda, acesas no hover; as bolinhas de conexão no meio ficam por cima) só uma
   delas. As bordas arrastadas se movem (com snap na grade) e as opostas ficam paradas: uma raiz
   recebe o novo `x`/`y` (`rootPosition`), um filho tem o `offset` corrigido pela posição que o
   layout calcula com o novo tamanho. Só a dimensão arrastada vira própria (`w` ou `h`): arrastar um
   lado deixa a outra seguindo o conteúdo. O arraste inteiro é um passo do histórico.
   **Misturar mapa e diagrama:** Tab cria um tópico filho em qualquer nó; o menu do nó tem
   "Adicionar elemento filho…" (o `QuickAdd` cria o elemento escolhido como filho), "Transformar
   em…" (troca o tipo, inclusive tópico ↔ elemento; uma raiz mantém a caixa no lugar), "Pendurar
   em…" (desenha uma linha até o novo pai, como uma conexão, e chama `setParent`) e "Soltar do ramo"
   (vira raiz onde está). Enter num tópico cria um irmão; em outro elemento, edita. As setas navegam
   pela árvore, mas movem um elemento solto (raiz que não é tópico). Excluir um nó leva a
   subárvore (uma raiz com filhos pede confirmação).
   Um clique só seleciona. O painel do elemento (inspector, editor rico e ações rápidas da IA) abre
   pelo botãozinho que aparece na diagonal do canto superior direito da caixa selecionada (fora dela, para não cobrir a alça de redimensionar) (tópico ou elemento) ou pelo clique do
   botão do meio sobre a caixa (seleciona e abre); fica em
   `panelFor` e fecha quando a seleção muda (inclusive pelo clique direito, que só abre o menu).
   Conexões abrem o painel direto ao serem clicadas. O duplo clique é a edição rápida em texto
   simples: Enter salva e Shift+Enter quebra a linha (no bloco de código, Enter quebra e ⌘/Ctrl+Enter
   salva).
   **Seleção múltipla:** `useBoardUI.multi` guarda os ids (nós, nunca conexões)
   quando há dois ou mais; com um só, vale a seleção simples (`selectMany` decide). Entra pelo
   retângulo (pega o que ele toca; zonas só se ficarem inteiras dentro, para que um retângulo em volta do
   que está numa zona não a pegue junto), por Shift/⌘+clique (alterna o item; Shift no retângulo soma) e por ⌘/Ctrl+A.
   O grupo ganha contorno `.multi-selected` e pode ser arrastado junto, a partir de qualquer item dele
   (raízes pela posição, filhos pelo `offset`; zonas levam as raízes que contêm; um nó cujo ancestral também está no grupo é
   ignorado, pois já vai com a subárvore), movido pelas setas, excluído (um passo do histórico;
   confirma se apagar uma árvore inteira), copiado/colado e duplicado, e tem menu de contexto próprio,
   aberto pelo clique direito num item do grupo ou no fundo (que mantém a seleção) (inclusive fixar no contexto da IA, que também recebe o grupo como seleção). Copiar/duplicar gera
   um `BoardClip` com os nós, suas subárvores e as conexões internas; ao colar (`addElements`, ids
   novos), cada nó copiado vira uma raiz, no lugar onde estava a sua caixa (o grupo centrado no
   ponteiro ou no clique do menu), com todos os campos idênticos (texto rico, ícones, cores, tamanhos).
   **Clipboard entre abas e boards (`lib/clipboard.ts`):** copiar grava o `BoardClip` no clipboard
   do sistema como texto JSON marcado (`{"type":"sinapsi/clipboard","version":1,…}`), então dá para
   colar em outra aba, em outro board ou em outra instância do Sinapsi. ⌘C/⌘V usam os eventos nativos
   `copy`/`paste` (sem pedir permissão; campos de texto, edição, apresentação e preview da IA ficam de
   fora); o "Copiar" do menu usa `navigator.clipboard.writeText` (ou `execCommand("copy")` fora de
   https/localhost). Ao colar, `parseClip` valida o conteúdo (versão, nós via `isNode`/`migrateNode`,
   árvores e conexões fechadas no recorte); se não for compatível, nada acontece. Os menus (fundo,
   nó e seleção múltipla) têm "Colar aqui": ao abrir, o menu lê o clipboard (`peekClip`) se a
   permissão de leitura já foi concedida (Chromium), e o item fica desabilitado ("incompatível") se
   ele não tiver elementos do Sinapsi. Se não dá para ler sem perguntar (permissão ainda não dada,
   Firefox, Safari), o item fica habilitado e lê ao clicar (`readClip`, que pode pedir a permissão;
   conteúdo incompatível não cola nada). Sem acesso ao clipboard, vale a última cópia da própria aba.
4. **Modos:** apresentação (somente leitura, controles somem), tela cheia, minimapa. Os toggles
   Componentes (paleta), Grade (snap) e Minimapa sempre começam desligados ao abrir o editor.
5. **Barra de ferramentas:** busca, desfazer/refazer, renomear, reorganizar, expandir/recolher tudo,
   centralizar, atalhos, imprimir, exportar, IA.
6. **Expandir/recolher tudo:** `setCollapsedAll` (`store.ts`) muda o `collapsed` de todos os
   nós com filhos, no board inteiro (barra e menu do canvas) ou na subárvore de um nó (menu
   do nó: "Expandir/Recolher ramo inteiro"). Recolher mantém aberto o topo (cada raiz, ou o
   tópico), para que seus filhos diretos continuem visíveis; expandir remove a flag. Depois, a view
   se ajusta ao board (ou à subárvore) assim que o novo layout é medido, e um tópico selecionado que
   ficou oculto passa a seleção ao ramo recolhido que o contém.

### Texto rico

Todo texto do board (tópicos, notas, texto livre, nomes de componentes e zonas, a descrição —
campo `detail` — de componentes e zonas, rótulos de conexões; não o bloco de código) é guardado num Markdown leve (`lib/richtext.ts`), então textos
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

### Troca rápida de board (`BoardSwitcher`)

No painel do canto superior esquerdo, ao lado do botão que volta à lista, um botão de setas abre um
modal com os outros boards (editados mais recentemente primeiro), filtráveis pelo título com o
mesmo `createSearchIndex`. Setas/Tab navegam, Enter ou clique abre o board escolhido via
`router.push("/map/[id]")` (navegação no cliente; o `Editor` remonta o `BoardEditor` pela `key`).

O modal "novo" da página inicial não separa mapa mental de diagrama: tem os cards "Em
branco" (um board vazio) e "Criar com IA" (veja abaixo) e uma lista de modelos com abas por categoria (`CHOOSER_CATEGORIES` em
`MapList.tsx`: "Mapas mentais" e as `TEMPLATE_CATEGORIES` dos diagramas). Templates de diagrama
(`lib/diagram/templates.ts`) são escritos com presets (`type: "database"`…), que
`instantiateTemplate` transforma em componentes e zonas genéricos com o ícone e a cor do preset;
sem rótulo, o nó recebe o nome traduzido do preset. São instanciados com rótulos traduzidos e ids novos; nome e descrição
ficam em `home.templates.<id>`, e rótulos começando com `@` em
`diagram.words`. Modelos de mapa mental (`lib/mindTemplates.ts`) descrevem árvores de tópicos cujos
textos ficam em `home.mindTemplates.<id>.topics.<chave>` (a raiz é `root`); `instantiateMindTemplate`
gera os nós com ids novos, alternando os filhos da raiz entre direita e esquerda, e
`createMap(título, árvore)` cria o board com essa árvore.

Ao lado de "Em branco" há o card **"Criar com IA"**, que troca o modal por um campo de pedido; o
botão "Criar com IA" no cabeçalho da home, ao lado de "Novo Sinapsi", abre o modal já nesse campo. Ao
enviar, o `MapList` cria um board vazio, enfileira o pedido (embrulhado em `home.aiCreatePrompt`,
que pede para montar do zero e dar um título) com `useAI.queue(mapId, prompt)` e abre o editor. O
`BoardEditor`, assim que a vista está posicionada (`fitted`), retira o pedido com
`useAI.takePending(mapId)` e roda `useAI.run` normalmente, então o resultado passa pela mesma
revisão (aceitar/descartar) dos demais pedidos. A retirada é adiada um tick para que uma montagem
desfeita na hora (Strict Mode) não perca o pedido.

## IA

### Fluxo

1. O usuário escreve um pedido (opcionalmente com imagens) na `CommandBar`, ou escolhe uma ação
   rápida no painel do elemento selecionado.
2. `useAI.run` (`lib/ai/client.ts`) envia `POST /api/ai` com o board, as caixas renderizadas, a
   seleção, o contexto fixado (veja "Contexto da IA"), a área visível, o pedido, as imagens e o
   idioma (`AIRequest` em `lib/ai/protocol.ts`).
   Um board criado com "Criar com IA" no modal "novo" entra aqui com o pedido enfileirado em
   `useAI.pending` (veja acima).
3. No servidor, `runBoardAgent` (`lib/ai/agent.ts`) descreve o board em texto: os nós como
   árvores (cada raiz com seus filhos indentados), com ids curtos (`t…` tópicos, `s…` outros
   elementos, `e…` conexões). Também informa a caixa que todo o conteúdo do board ocupa (mesmo com contexto
   fixado) e a área visível, para pedidos como "à direita do board". Depois roda um loop de até 8 turnos com o Claude, que altera o board
   por **ferramentas** (`add_topic`, `add_shape`, `connect`, `update`, `move`, `delete`, `rename_board`).
   `add_topic` e `add_shape` aceitam como pai qualquer elemento; `update` troca o tipo (inclusive
   tópico ↔ elemento), move para outro pai ou solta (`parent: null` com `x`/`y`), e posiciona o nó
   na árvore: `side` (lado da raiz, para filhos diretos) e `index` (ordem entre os irmãos do mesmo
   lado). `move` desloca várias raízes (com suas árvores) por `dx`/`dy`. O system prompt manda
   **alterar o que já existe em vez de recriar**: reorganizar é editar, trocar tipo, pai, lado, ordem
   e posição, mantendo ids e conexões; só cria o que falta e só apaga o que o pedido remove. A
   descrição do board mostra o `side` dos filhos diretos de uma raiz. `add_shape` cria
   um dos tipos genéricos, e a IA escolhe o ícone (a lista de `ICON_NAMES` vai no system prompt, e
   qualquer emoji também vale; o resto volta como erro, via `isIcon`) e as cores (`color`, `bg`, `iconBg`) e o tamanho. Em tópicos (`add_topic`/`update`) a IA também pode
   definir `fill`, `bg`, `ink` e `border`.
4. Cada chamada de ferramenta é convertida numa operação (`AIOp`, `lib/ai/ops.ts`: `add_node`,
   `connect`, `update`, `move`, `delete`, `rename_board`) e aplicada pela
   mesma função `applyOp` numa cópia do board no servidor. Se falhar, o erro volta ao Claude para
   ele corrigir; se passar, a operação é emitida no stream.
   O resultado de `add_topic`/`add_shape`/`update` de um nó traz a caixa estimada dele depois da
   mudança e, se ele estiver numa árvore, a caixa da árvore inteira (`placedResult`): o servidor roda
   `computeLayout` sobre a cópia com os tamanhos medidos que vieram no pedido (`boxes`) e, para os
   nós novos ou cujo tamanho a mudança invalidou (texto, tipo, ícone, `w`/`h`, pai), `estimateSize`.
   Assim a IA posiciona o que cria em seguida sem sobrepor o que acabou de criar.
   Se a mudança fizer a árvore do nó passar a sobrepor algum elemento de fora dela (comparando o
   layout antes e depois, para não repetir sobreposições que já existiam), o resultado termina com
   um aviso listando os elementos atingidos e suas caixas, para a IA corrigir no turno seguinte.
   Ficar inteiramente dentro de uma zona (ou uma zona dentro de outra) não conta como sobreposição.
5. O navegador aplica cada operação recebida com o mesmo `applyOp` sobre uma cópia (`preview`). O
   editor mostra a cópia em modo somente leitura, destacando o que foi adicionado ou alterado.
6. Ao final, a `ReviewBar` permite **aceitar** (`replaceMap(preview)`, que vira um passo do
   histórico e é sincronizado normalmente) ou **descartar**.

### Contexto da IA

O usuário pode fixar nós como **contexto da IA** (menu de contexto → "Adicionar ao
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
  - os nós fixados, com a sua subárvore e, numa zona, as árvores que estão dentro dela;
  - os selecionados, sem subárvore;
  - o caminho até a raiz e a área da árvore, para os ramos;
  - as conexões que tocam o recorte, com a outra ponta resumida.

  O resto do board vira só uma contagem e as áreas ocupadas, para a IA não sobrepor nada. O system
  prompt explica esse modo num parágrafo fixo, para não invalidar o cache.

O stream é NDJSON: um `AIEvent` por linha (`op`, `message`, `error`, `done`). Erros da API são
convertidos em códigos (`auth`, `rate_limit`, `overloaded`…) traduzidos na interface. A chave da
API vem de `ANTHROPIC_API_KEY` (veja `.env.example`).

## Ícones (`components/icons`)

Todos os ícones ficam num só lugar. O `icon` de um nó é o **nome de um glifo** ou **um emoji**.

- `glyphs.tsx`: os glifos (SVG 24×24 de traço, na cor atual), por nome (`GLYPHS`).
- `keywords.ts`: palavras de busca de cada glifo, em português e inglês, além do próprio nome
  (que é quebrado nas maiúsculas: `trendUp` → "trend up").
- `emojis.ts`: os emojis oferecidos no seletor, por grupo, com palavras de busca em português e
  inglês. Qualquer emoji é aceito como ícone; esta lista é só o que o seletor mostra.
- `index.tsx`: `TechIcon` (desenha um glifo, ou o emoji como `<text>` dentro do mesmo SVG, então
  funciona igual em todo lugar, inclusive na miniatura e na exportação; um nome desconhecido vira
  `grid`), `ICON_NAMES`, `isGlyph`, `isEmoji` (um único grafema pictográfico), `isIcon` e a busca
  (`ICON_ENTRIES`, `searchIcons`: todas as palavras da busca precisam aparecer, sem acento nem
  caixa; palavras exatas vêm primeiro).
- `IconPicker.tsx`: o seletor do Inspector (componentes, zonas e tópicos), com busca e duas
  seções, ícones e emojis. Os glifos também são achados pelos nomes traduzidos dos presets que os
  usam.

Para adicionar um ícone: o desenho em `glyphs.tsx` e as palavras em `keywords.ts`; um emoji: uma
linha em `emojis.ts`.

## Exportação, importação e impressão (`lib/export.ts`)

- **PNG:** renderiza o conteúdo do viewport dentro das caixas do board com `html-to-image`, no tema
  atual.
- **Imprimir:** renderiza no tema claro, ajusta numa página (orientação conforme o formato) e abre a
  impressão num iframe oculto.
- **JSON:** o board como está (`*.sinapsi.json`). Se o board tem histórico, o usuário pode marcar
  "Incluir histórico de edição": o arquivo leva um campo `history` (`MapHistory`) ao lado do board.
- **Importar (`MapList`):** `parseBoard`/`parseHistory` validam e convertem arquivos de versões
  antigas; `importMap` cria o board com id novo e ids de nó novos (inclusive os que só existem no
  histórico), remapeando conexões, `rootId` e o histórico. Se houver histórico válido, o board é salvo primeiro (`saveNow`) e depois o histórico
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
