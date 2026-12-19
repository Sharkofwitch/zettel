# zet-tel

**Live: [zettel.jsz1.me](https://zettel.jsz1.me)** · [Product page](https://zettel.jsz1.me/product)

Calm notes in the browser with a serious writing surface. Write a
note like a document, present the same note as slides (`---` starts
a new slide), export it as print/PDF, HTML, a slide deck or plain
markdown — free for everyone, no account, no learning curve. The
product page lives at `/product`; the editor is `/`, and share and
room links keep landing in the editor as before.

Your notes stay on your device: they live in the browser's
localStorage (keys `zet.tel:*`; the original single-document keys
`zet.tel:doc` / `zet.tel:name` are still mirrored from the active
note, so old texts and links keep working). A share link carries the
text itself (`#s=` base64, `#s2=` gzipped when shorter) and opens as
a new note for the reader — it never overwrites their own notes.

Rooms (`#room=<id>`) are the one exception to "on your device":
while a room is open, the note's text is relayed through a realtime
server so everyone in the room sees it. It is deliberately simple —
the whole text is broadcast and the last writer wins. There is no
merge, no read-only link, and anyone with the link can write.

## What it does

- **Write** — a quiet markdown editor (write / split / read / live
  views) with syntax highlighting in the source, focus mode (current
  paragraph or sentence stays, the rest fades), typewriter mode
  (your line rests mid-screen), optional style hints, list
  continuation, auto-pairs and undo-safe formatting
- **Library** — many notes with full-text search, `[[wiki links]]`
  with backlinks, `#tags`, an outline, and a quick opener (⌘K)
- **Rich text** — GFM tables and tasks (tickable in the preview),
  footnotes, `==highlight==`, KaTeX maths, syntax-highlighted code,
  diagrams, runnable Python, charts from CSV rows, and images that
  insert immediately by drop, paste, picker (several at once) or URL
  (embedded or linked, your choice) — size, alignment, alt text and
  caption live in the markdown line, editing is an offer afterwards
- **Present** — slides from the same text with deterministic
  auto-layout (title, split beside an image, full image, two
  columns, quote, code, table, chart, list; anything mixed keeps
  the centred flow), per-slide layout directives, an opt-in titles
  deck (headings are slides, paragraphs are speaker notes),
  one-tap slide themes, overview grid (`G`) naming each layout,
  speaker notes (`<!-- notes: … -->`, optionally as subtitles)
  with next-slide preview, timer with target, laser pointer and
  per-slide ink, fullscreen, images dropped straight onto a slide,
  and `.pptx` / slides HTML / slides PDF exports that mirror the
  stage geometry and carry the same notes
- **Publish** — typeset print layout (save as PDF in the print
  dialog), HTML with images and diagrams embedded (math styles load
  from a CDN), markdown with images inlined, plain text, rich-text
  clipboard, and a full bundle (`.zet.json`: all notes, images,
  settings, history). Exports name what they could not carry —
  missing images become labelled placeholders, linked images are
  fetched when their server allows it. A share link can be copied
  as an article (read view) or as a slideshow (notes as subtitles)
- **Safety** — raw HTML in a note is shown as text, never executed;
  link schemes are allowlisted; maths and diagrams render without
  script trust. Opening a share link, a room, a template or a file
  always creates a new note instead of replacing one. If the browser
  refuses to save, the app says so and offers a bundle export.
- **Look** — the szark.org family: warm ivory, ink, one gold accent,
  serif page, quiet chrome that hides while you write, light and
  dark as equals

## Tech stack

- TanStack Start (React 19, TanStack Router) with Vite and TypeScript
- Tailwind CSS 4
- Markdown pipeline: remark/rehype with GFM, KaTeX, highlighting, diagrams
- Supabase Realtime broadcast for rooms (see above — no merge)
- Bun as package manager (`bun.lock`)

Some scaffold dependencies from the original template are still in
`package.json` although the app no longer uses them; removing them
needs a lockfile regeneration and is tracked separately.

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
├── components/   # editor, library, preview, presentation, panels
├── hooks/        # React hooks
├── integrations/ # external service integrations (Supabase)
├── lib/          # notes, shortcuts, slides, images, collab, docs
├── router.tsx    # router setup
├── server.ts     # server entry
└── start.ts      # app start configuration
supabase/         # Supabase configuration/migrations
```

## Continuous integration

Every pull request and every push to `main` runs
[`.github/workflows/ci.yml`](.github/workflows/ci.yml): typecheck,
lint and unit tests (`bun test`, pure-logic smoke tests in
`src/lib/core.test.ts`) in one job, a production build with a
bundle-size report in another, and a non-blocking dependency audit.
Locally the same gate is:

```bash
bun install --frozen-lockfile
bun run typecheck && bun run lint && bun run test && bun run build
```

Lint is a ratchet: legacy findings (`no-explicit-any`,
`no-empty-function` and friends) and Prettier formatting findings
are warnings, capped by `--max-warnings 722` in the lint script
(608 formatting + 114 legacy). That number may only shrink —
lower it whenever warnings are fixed; new warnings fail CI.
Correctness rules (e.g. `react-hooks/rules-of-hooks`) stay hard
errors. The formatting warnings are pre-existing: run
`bun run format` locally to clear them, then Prettier goes back
to a hard error.

Recommended branch protection for `main`: require the
**Typecheck, lint & tests** and **Build** checks (the audit job is
informational and should not block merges), require branches to be
up to date before merging, and disallow force pushes.
