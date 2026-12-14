# Sinapsi

Criador de mapas mentais com canvas infinito (MVP).

## Rodando

```bash
npm install
npm run dev
```

Abra http://localhost:3000.

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind CSS 4
- [React Flow](https://reactflow.dev) (`@xyflow/react` 13) para o canvas infinito
- Zustand (com `persist`) para estado e armazenamento no `localStorage`
- `html-to-image` para exportar PNG

## Estrutura

```
src/
  app/
    page.tsx              # lista de mapas
    map/[id]/page.tsx     # editor
  components/
    MapList.tsx           # criar, abrir, renomear, excluir, importar
    editor/Editor.tsx     # canvas, toolbar, atalhos, exportação
    editor/MindNodeView.tsx  # nó customizado + edição inline
  lib/
    types.ts              # MindMap / MindNode (árvore)
    store.ts              # store persistida (mapas) + store do editor (seleção/edição)
    layout.ts             # layout automático em árvore (esquerda/direita)
    colors.ts             # paleta dos ramos
```

O mapa é guardado como uma árvore (`nodes` por id, com `parentId` e `children`).
Os nós e arestas do React Flow são derivados dela a cada render. A posição vem do
layout automático mais um `offset` manual opcional (quando o usuário arrasta um
nó, a subárvore inteira acompanha). "Reorganizar" limpa os offsets.

## Atalhos

| Tecla | Ação |
| --- | --- |
| Tab | Novo filho |
| Enter | Novo irmão / confirmar edição |
| Shift + Enter | Quebra de linha |
| F2, duplo clique ou começar a digitar | Editar |
| Delete / Backspace | Excluir tópico e filhos |
| Espaço | Recolher / expandir |
| Setas | Navegar |
| Esc | Cancelar edição / desmarcar |
| ? | Mostrar atalhos |
