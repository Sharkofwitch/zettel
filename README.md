<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/hero-v2-dark.svg"><img src="assets/readme/hero-v2-light.svg" width="100%" alt="zettel — a calm Markdown studio in the browser"></picture>

<p align="center"><sub><a href="https://zettel.jsz1.me">OPEN ZETTEL</a> &nbsp;·&nbsp; <a href="https://zettel.jsz1.me/product">PRODUCT PAGE</a> &nbsp;·&nbsp; <a href="#01--features">FEATURES</a> &nbsp;·&nbsp; <a href="#04--getting-started">GETTING STARTED</a> &nbsp;·&nbsp; <a href="docs/README.md">DOCS</a> &nbsp;·&nbsp; <a href="LICENSE">MIT LICENSE</a></sub></p>

**zettel** is a calm Markdown studio that lives in your browser. Write a
note like a document, present the same note as slides — `---` starts a new
slide — and export it as print/PDF, HTML, a slide deck or plain Markdown.
Free for everyone, no account, no learning curve: five minutes of reading
in, then it gets out of your way. The
[product page](https://zettel.jsz1.me/product) shows the whole studio as a
scroll-driven 3D product film — typing, presenting and exporting simulated
in ten scenes — while trying things out belongs in the app itself. Inside,
**Learn Markdown** starts from a purpose (lecture notes, an essay, a talk,
research, a meeting, a poem, a portfolio, exam prep) with a starter you can
insert and a guide paired to it.

Your notes stay on your device. They live in the browser's localStorage
(the original single-document keys are still mirrored from the active note,
so old texts and links keep working), images in IndexedDB. A share link
carries the text itself and opens as a **new** note for the reader — it
never overwrites their own notes.

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/plate-v2-dark.svg"><img src="assets/readme/plate-v2-light.svg" width="100%" alt="Write, present, publish — one text, three surfaces"></picture>

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/header-features-v2-dark.svg"><img src="assets/readme/header-features-v2-light.svg" width="100%" alt="01 — Features"></picture>

## 01 · Features

|                     |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Write**           | Quiet Markdown editor (write / split / read / live) with syntax highlighting in the source, focus mode — the current paragraph or sentence stays, the rest fades — and typewriter mode, where your line rests mid-screen. Optional style hints, list continuation, auto-pairs, undo-safe formatting                                                                                                                                                                                                                                        |
| **Library**         | Many notes with full-text search and replace, `[[wiki links]]` with backlinks, `#tags`, an outline with scrollspy, and a quick opener (⌘K)                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Rich text**       | GFM tables and tasks (tickable in the preview), footnotes, `==highlight==`, KaTeX maths, syntax-highlighted code, diagrams, runnable Python, charts from CSV rows, and images by drop, paste, picker or URL — size, alignment, alt text and caption live in the Markdown line                                                                                                                                                                                                                                                              |
| **Present**         | Slides from the same text with deterministic auto-layout: title, split beside an image, full image, two columns, quote, code, table, chart, list. Per-slide layout directives, an opt-in titles deck (headings are slides, paragraphs are speaker notes), one-tap slide themes, a slide workbench (one fixed 16:9 slide, its full Markdown below, a layout picker showing only fitting layouts as miniatures), overview grid (`G`) with Edit slide, speaker notes with next-slide preview, timer, laser pointer, per-slide ink, fullscreen |
| **Publish**         | Print/PDF, standalone HTML, PPTX with speaker notes, plain Markdown, a `.zet.json` bundle with notes, images and settings, rich-text copy, and share links as article or slideshow. Exports name what they could not carry                                                                                                                                                                                                                                                                                                                 |
| **Share**           | A link carries the text itself (`#s=`, gzipped `#s2=` when shorter) and always opens as a new note. Rooms (`#room=<id>`) relay one note live to everyone with the link                                                                                                                                                                                                                                                                                                                                                                     |
| **Safe by default** | Raw HTML in a note is shown as text, never executed. Link schemes are allowlisted; maths and diagrams render without script trust. Opening a share link, room, template or file always creates a new note                                                                                                                                                                                                                                                                                                                                  |
| **Look**            | Warm ivory, ink, one gold accent, a serif page, quiet chrome that hides while you write — light and dark as equals                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Learn**           | “Start with a purpose”: eight use cases — lecture, essay, talk, research, meeting, poem, portfolio, exam prep — each with an outcome, three steps, a starter preview you can insert as a new note, and a paired guide                                                                                                                                                                                                                                                                                                                      |
| **Product page**    | A 3D scroll product film in ten scenes: simulated typing, the four views, the library, a simulated presentation, maths/code/tables, the Learn deck, the export arc, privacy counters and a quiet finale. It shows; the app is where you try                                                                                                                                                                                                                                                                                                |

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/header-how-it-works-v2-dark.svg"><img src="assets/readme/header-how-it-works-v2-light.svg" width="100%" alt="02 — How it works"></picture>

## 02 · How it works

- The [product page](https://zettel.jsz1.me/product) is the front door: a
  scroll-driven 3D product film that presents the studio scene by scene
  (simulated typing, presentation and export) instead of offering a
  try-it editor — trying belongs in the app. The editor is `/`; share and
  room links land in the editor. On narrow portrait screens the film uses
  its own choreography so captions, cards and controls stay separated.
- Notes and settings live in **localStorage**, images in **IndexedDB**.
  Nothing is uploaded unless you share a link or open a room. If the
  browser refuses to save, zettel says so and offers a bundle export.
- **Rooms** are the one exception: while a room is open, the note's text is
  relayed through a realtime server so everyone in the room sees it. It is
  deliberately simple — the whole text is broadcast and the last writer
  wins. No merge, no read-only link, anyone with the link can write.
- Exports are honest about gaps: missing images become labelled
  placeholders, linked images are fetched when their server allows it, and
  speaker notes never leak into reading or export surfaces unasked.

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/header-tech-stack-v2-dark.svg"><img src="assets/readme/header-tech-stack-v2-light.svg" width="100%" alt="03 — Tech stack"></picture>

## 03 · Tech stack

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/chips-v2-dark.svg"><img src="assets/readme/chips-v2-light.svg" width="100%" alt="Stack: TanStack Start, React 19, TypeScript, Tailwind 4, KaTeX, Mermaid, Bun, Vercel"></picture>

- [TanStack Start](https://tanstack.com/start) (React 19, TanStack Router)
  with Vite and TypeScript
- [Tailwind CSS 4](https://tailwindcss.com/)
- Markdown pipeline: remark/rehype with GFM, KaTeX, highlighting, diagrams
- Supabase Realtime broadcast for rooms (see above — no merge)
- [Bun](https://bun.sh/) as package manager (`bun.lock`), deployed on Vercel

The original template's scaffold leftovers are being removed in audit
rounds: unused collaboration, form and highlighting packages and dead
example server code are already gone, and the lockfile shrank from 990 to
895 entries. Some template UI dependencies remain in `package.json`; see
[Security and audit](docs/security-and-audit.md) for the current state.

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/header-getting-started-v2-dark.svg"><img src="assets/readme/header-getting-started-v2-light.svg" width="100%" alt="04 — Getting started"></picture>

## 04 · Getting started

```bash
git clone https://github.com/Sharkofwitch/zettel.git
cd zettel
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

Lint is at zero: the legacy warning ratchet (684 warnings, once capped at 722) was cleared completely, the cap is gone, and every rule — including
Prettier formatting — is an error again. `bun run lint` must stay at
0 errors and 0 warnings. See [Development](docs/development.md).

### Documentation

- [Docs index](docs/README.md) — where everything lives
- [Product and Learn](docs/product-and-learn.md) — the product film, Learn
  Markdown, controls state and open audit items
- [Architecture](docs/architecture.md) — routes, storage, share links,
  rooms, rendering safety
- [Development](docs/development.md) — scripts, CI gate, lint-zero policy,
  validation discipline
- [Security and audit](docs/security-and-audit.md) — rendering safety,
  dependency-audit state and the accepted residual finding

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/header-limits-honestly-v2-dark.svg"><img src="assets/readme/header-limits-honestly-v2-light.svg" width="100%" alt="05 — Limits, honestly"></picture>

## 05 · Limits, honestly

- Notes live in one browser on one device. There is no account and no
  sync; the `.zet.json` bundle is the backup and the way to move.
- Rooms are last-writer-wins broadcast, not a CRDT — simultaneous editing
  can overwrite. Anyone with a room link can write.
- Images do not travel inside share links or rooms; a shared note shows
  labelled placeholders where embedded images were.
- Runnable Python loads from a CDN; an infinite loop hangs the tab.
- Hand-typed images without a stored aspect ratio can show plate
  whitespace instead of their natural proportion; images inserted through
  the app carry their ratio.
- The dependency audit in CI is non-blocking and currently red: after two
  cleanup rounds the likely remaining finding is a low-severity,
  unreviewed advisory in a transitive PPTX-export dependency with no
  published fix, on a code path zettel does not call. It is accepted and
  documented, not ignored — see
  [Security and audit](docs/security-and-audit.md).

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/divider-v2-dark.svg"><img src="assets/readme/divider-v2-light.svg" width="100%" alt=""></picture>

**License** — MIT, see [LICENSE](LICENSE). Made by
[Jakob Szarkowicz](https://github.com/Sharkofwitch).

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/footer-v2-dark.svg"><img src="assets/readme/footer-v2-light.svg" width="100%" alt="zettel — one text, write it, present it, publish it"></picture>
