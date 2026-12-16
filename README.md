# Sinapsi

Visual board editor on an infinite canvas: mind map trees and technical diagrams (components,
zones, notes, code blocks, text) side by side, freely connected, with an AI assistant (Claude)
that creates and changes the board from a plain-language request.

## Running

```bash
npm install
cp .env.example .env.local   # set ANTHROPIC_API_KEY to use the AI
npm run dev
```

Open http://localhost:3000.

Boards are stored in a local JSON file, `data/db.json`.

### With Docker

```bash
cp .env.example .env.local   # optional: ANTHROPIC_API_KEY for the AI
docker compose up -d --build
```

Open http://localhost:3000. The host's `data/` folder is mounted at `/app/data` in the container,
so the boards stay in `data/db.json` here even if the container is removed. Stop with
`docker compose down`; after code changes, run `docker compose up -d --build` again.

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS 4
- Zustand for state, synced to the local JSON database through the app's API routes
- A custom canvas (pan, zoom, minimap, context menu) — no graph library
- next-intl for routes and translations (pt, en, it, fr, de)
- Anthropic SDK for the board AI
- `html-to-image` to export PNG and print

## Architecture

See [docs/architecture.md](docs/architecture.md) for how everything fits together: data model,
database and sync, undo/redo, the editor and canvas, the AI flow, export/import, i18n and theming.

## Shortcuts

| Key | Action |
| --- | --- |
| ⌘/Ctrl + Z | Undo |
| ⇧⌘Z / Ctrl + Y | Redo |
| Tab | New child |
| Enter | New sibling / confirm edit |
| Shift + Enter | Line break while editing |
| F2, double click or start typing | Edit text |
| Delete / Backspace | Delete topic and children |
| Space | Collapse / expand |
| Arrows | Move between topics |
| Blue dots | Connect topics and components |
| ⌘/Ctrl + D | Duplicate component |
| ⌘/Ctrl + C / V | Copy / paste component |
| Right-click | Quick menu (Shift: browser menu) |
| Esc | Cancel / deselect |
| Middle button + drag | Pan the canvas |
| Drag background | Select several items (Shift: add) |
| Shift/⌘ + click | Add to / remove from the selection |
| Scroll | Zoom |
| ? | Show shortcuts |
