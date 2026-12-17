# zet-tel

A private, experimental note-taking web app in the Zettelkasten spirit:
Markdown notes with maths, diagrams and realtime collaboration, backed
by Supabase. Scaffolded with Lovable on TanStack Start.

## Tech stack

- [TanStack Start](https://tanstack.com/start) (React 19, TanStack
  Router + Query) with Vite and TypeScript
- Tailwind CSS 4 with shadcn/ui (Radix) components
- [Supabase](https://supabase.com/) for backend/data (`supabase/`)
- Yjs (y-webrtc / y-websocket) for realtime collaboration
- Markdown pipeline: remark/rehype with GFM, KaTeX maths, syntax
  highlighting and Mermaid diagrams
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

> **Security note:** a `.env` file is currently committed in this
> repository. It should be removed from version control (and any
> contained keys rotated), with `.env` added to `.gitignore`.

## Structure

```text
src/
├── routes/       # file-based routes (__root.tsx, index.tsx)
├── components/   # UI components
├── hooks/        # React hooks
├── integrations/ # external service integrations (Supabase)
├── lib/          # helpers
├── router.tsx    # router setup
├── server.ts     # server entry
└── start.ts      # app start configuration
supabase/         # Supabase configuration/migrations
```
