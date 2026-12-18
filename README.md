# zet-tel

A single page that becomes everything: a browser-based markdown studio
inspired by iA Writer and iA Presenter. Write a text like a document,
present the same text as slides (`---` starts a new slide), export it
as a finished PDF, HTML page, PowerPoint or plain markdown — a real
alternative to Word and PowerPoint, free for everyone, no account.

Your words stay on your device: texts live in the browser's
localStorage (keys `zet.tel:*`, unchanged since the first version, so
old texts keep working), shareable as a link that carries the text
itself (`#s=<base64>`), or live with others in a peer-to-peer room
(`#room=<id>`, Yjs/WebRTC).

## What it does

- **Write** — quiet markdown editor (write / split / read / live views),
  focus mode, typewriter mode, GFM tables and tasks, KaTeX maths,
  syntax highlighting, Mermaid diagrams, runnable Python (Pyodide),
  images by paste, drop or picker with a small editor
- **Present** — slides from the same text, keyboard navigation,
  overview grid (`G`), speaker notes (`<!-- notes: … -->`), timer,
  laser pointer and ink, fullscreen, `.pptx` export
- **Publish** — typeset A4 PDF with cover and page numbers,
  self-contained HTML, markdown, plain text, rich-text clipboard,
  full workspace bundle (`.zet.json`)
- **Find** — full-text search (`⇧⌘F`) across the current page and all
  local snapshots; autosave plus version history throughout
- **Look** — the szark.org family: warm ivory, ink, gold line, serif
  headlines, liquid glass with opaque fallbacks, light and dark

## Tech stack

- [TanStack Start](https://tanstack.com/start) (React 19, TanStack
  Router + Query) with Vite and TypeScript
- Tailwind CSS 4 with shadcn/ui (Radix) components
- Markdown pipeline: remark/rehype with GFM, KaTeX, highlighting, Mermaid
- Yjs (y-webrtc / y-websocket) for realtime collaboration
- Supabase scaffolding (`supabase/`) — the writing experience itself
  needs no backend and no account
- Bun as package manager (`bun.lock`)

## Getting started

```bash
git clone https://github.com/Sharkofwitch/zet-tel.git
cd zet-tel
bun install
bun run dev
```

Other scripts: `bun run build`, `bun run preview`, `bun run lint`,
`bun run format`. Supabase credentials are read from environment
variables — keep them in a local, uncommitted `.env` file.

## Structure

```text
src/
├── routes/       # file-based routes (__root.tsx, index.tsx)
├── components/   # editor, preview, presentation, panels
├── hooks/        # React hooks
├── integrations/ # external service integrations (Supabase)
├── lib/          # helpers (docs, images, collab, pdf import)
├── router.tsx    # router setup
├── server.ts     # server entry
└── start.ts      # app start configuration
supabase/         # Supabase configuration/migrations
```
