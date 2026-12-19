<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/hero-dark.svg"><img src="assets/readme/hero-light.svg" width="100%" alt="zet-tel — calm notes in the browser"></picture>

<p align="center"><sub><a href="https://zettel.jsz1.me">LIVE</a> &nbsp;·&nbsp; <a href="https://zettel.jsz1.me/product">PRODUCT PAGE</a> &nbsp;·&nbsp; <a href="#01--features">FEATURES</a> &nbsp;·&nbsp; <a href="#04--getting-started">GETTING STARTED</a> &nbsp;·&nbsp; <a href="LICENSE">MIT LICENSE</a></sub></p>

**zet-tel** is a calm Markdown studio in the browser. Write a note like a
document, present the same note as slides (`---` starts a new slide), and
export it as print/PDF, HTML, a slide deck or plain Markdown — free for
everyone, no account, no learning curve.

Your notes stay on your device: they live in the browser's localStorage
(keys `zet.tel:*`; the original single-document keys `zet.tel:doc` /
`zet.tel:name` are still mirrored from the active note, so old texts and
links keep working). A share link carries the text itself (`#s=` base64,
`#s2=` gzipped when shorter) and opens as a new note for the reader — it
never overwrites their own notes.

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/plate-dark.svg"><img src="assets/readme/plate-light.svg" width="100%" alt="Write, present, publish — one text, three surfaces"></picture>

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/header-features-dark.svg"><img src="assets/readme/header-features-light.svg" width="100%" alt="01 — Features"></picture>

## 01 · Features

| | |
| --- | --- |
| **Write** | Quiet Markdown editor (write / split / read / live), syntax highlighting in the source, focus mode (current paragraph or sentence stays, the rest fades), typewriter mode (your line rests mid-screen), optional style hints, list continuation, auto-pairs, undo-safe formatting |
| **Library** | Many notes with full-text search, `[[wiki links]]` with backlinks, `#tags`, an outline, and a quick opener (⌘K) |
| **Rich text** | GFM tables and tasks (tickable in the preview), footnotes, `==highlight==`, KaTeX maths, syntax-highlighted code, diagrams, runnable Python, charts from CSV rows, images by drop, paste, picker or URL — size, alignment, alt text and caption live in the Markdown line |
| **Present** | Slides from the same text with deterministic auto-layout (title, split beside an image, full image, two columns, quote, code, table, chart, list), per-slide layout directives, an opt-in titles deck (headings are slides, paragraphs are speaker notes), one-tap slide themes, overview grid (`G`), speaker notes with next-slide preview, timer, laser pointer, per-slide ink, fullscreen |
| **Publish** | Typeset print layout (save as PDF), HTML with images and diagrams embedded, Markdown with images inlined, plain text, rich-text clipboard, and a full bundle (`.zet.json`: all notes, images, settings, history). Share links as article or slideshow |
| **Safety** | Raw HTML in a note is shown as text, never executed; link schemes are allowlisted; maths and diagrams render without script trust. Opening a share link, room, template or file always creates a new note |
| **Look** | Warm ivory, ink, one gold accent, serif page, quiet chrome that hides while you write — light and dark as equals |

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/header-how-dark.svg"><img src="assets/readme/header-how-light.svg" width="100%" alt="02 — How it works"></picture>

## 02 · How it works

- The product page lives at [`/product`](https://zettel.jsz1.me/product);
  the editor is `/`. Share and room links land in the editor.
- Notes and settings live in **localStorage**; images live in IndexedDB.
  Nothing is uploaded unless you share a link or open a room.
- **Rooms** (`#room=<id>`) are the one exception: while a room is open, the
  note's text is relayed through a realtime server so everyone in the room
  sees it. It is deliberately simple — the whole text is broadcast and the
  last writer wins. No merge, no read-only link, anyone with the link can
  write.
- Exports name what they could not carry — missing images become labelled
  placeholders, linked images are fetched when their server allows it. If
  the browser refuses to save, the app says so and offers a bundle export.

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/header-tech-dark.svg"><img src="assets/readme/header-tech-light.svg" width="100%" alt="03 — Tech stack"></picture>

## 03 · Tech stack

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/chips-dark.svg"><img src="assets/readme/chips-light.svg" width="100%" alt="Stack: TanStack Start, React 19, TypeScript, Tailwind 4, KaTeX, Mermaid, Bun, Vercel"></picture>

- [TanStack Start](https://tanstack.com/start) (React 19, TanStack Router)
  with Vite and TypeScript
- [Tailwind CSS 4](https://tailwindcss.com/)
- Markdown pipeline: remark/rehype with GFM, KaTeX, highlighting, diagrams
- Supabase Realtime broadcast for rooms (see above — no merge)
- [Bun](https://bun.sh/) as package manager (`bun.lock`), deployed on Vercel

Some scaffold dependencies from the original template are still in
`package.json` although the app no longer uses them; removing them needs a
lockfile regeneration and is tracked separately.

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/header-start-dark.svg"><img src="assets/readme/header-start-light.svg" width="100%" alt="04 — Getting started"></picture>

## 04 · Getting started

```bash
git clone https://github.com/Sharkofwitch/zet-tel.git
cd zet-tel
bun install
bun run dev
```

Other scripts: `bun run build`, `bun run preview`, `bun run lint`,
`bun run format`, `bun run typecheck`, `bun run test`. Supabase credentials
are read from environment variables — copy `.env.example` to a local,
uncommitted `.env` and fill in your own values. Never commit real secrets.

```text
src/
├── routes/       # file-based routes (__root.tsx, index.tsx, product)
├── components/   # editor, library, preview, presentation, panels
├── hooks/        # React hooks
├── integrations/ # external service integrations (Supabase)
├── lib/          # notes, shortcuts, slides, images, collab, docs
├── router.tsx    # router setup
├── server.ts     # server entry
└── start.ts      # app start configuration
supabase/         # Supabase configuration/migrations
assets/readme/    # README artwork (light/dark SVG)
```

### Continuous integration

Every pull request and every push to `main` runs
[`.github/workflows/ci.yml`](.github/workflows/ci.yml): typecheck, lint and
unit tests (`bun test`, pure-logic smoke tests in `src/lib/core.test.ts`)
in one job, a production build with a bundle-size report in another, and a
non-blocking dependency audit. Locally the same gate is:

```bash
bun install --frozen-lockfile
bun run typecheck && bun run lint && bun run test && bun run build
```

Lint is a ratchet: legacy findings and Prettier formatting findings are
warnings, capped by `--max-warnings 722` in the lint script. That number
may only shrink — new warnings fail CI. Correctness rules stay hard errors.

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/header-limits-dark.svg"><img src="assets/readme/header-limits-light.svg" width="100%" alt="05 — Limits, honestly"></picture>

## 05 · Limits, honestly

- Notes live in one browser on one device. There is no account and no sync;
  the `.zet.json` bundle is the backup and the way to move.
- Rooms are last-writer-wins broadcast, not a CRDT — simultaneous editing
  can overwrite. Anyone with a room link can write.
- Images do not travel inside share links or rooms; a shared note shows
  labelled placeholders where embedded images were.
- Runnable Python loads from a CDN; an infinite loop hangs the tab.
- The dependency audit in CI is informational: findings are mostly
  transitive scaffold dependencies until the lockfile is regenerated.

**License** — MIT, see [LICENSE](LICENSE).

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/footer-dark.svg"><img src="assets/readme/footer-light.svg" width="100%" alt="One text. Write it. Present it. Publish it."></picture>
