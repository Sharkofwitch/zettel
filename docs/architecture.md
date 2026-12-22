# Architecture

Back to the [docs index](README.md) · [Repository README](../README.md)

## Stack

- [TanStack Start](https://tanstack.com/start) with React 19, TanStack
  Router, Vite 7 and TypeScript.
- [Tailwind CSS 4](https://tailwindcss.com/) for styling; light and dark
  modes are equals.
- Markdown pipeline: `react-markdown` with remark/rehype plugins — GFM,
  breaks, emoji, maths (`remark-math` + `rehype-katex`), heading slugs and
  autolinks. KaTeX renders maths, highlight.js highlights code, Mermaid
  renders diagrams.
- PPTX export via `pptxgenjs`.
- Supabase Realtime broadcast for rooms.
- [Bun](https://bun.sh/) as package manager and test runner (`bun.lock`),
  deployed on Vercel. `vite.config.ts` delegates to
  `@lovable.dev/vite-tanstack-config`, which wires TanStack Start, React,
  Tailwind, tsconfig paths and Nitro; do not add those plugins manually.

## Layout of the code

```text
src/
├── routes/       # __root.tsx, index.tsx (the app), product.tsx
├── components/   # editor, library, preview, presentation, panels,
│                 # ProductPage.tsx, LearnMode.tsx, ui/ primitives
├── hooks/        # React hooks
├── integrations/ # external service integrations (Supabase)
├── lib/          # notes, shortcuts, slides, images, collab, guides,
│                 # core.test.ts (pure-logic smoke tests)
├── router.tsx    # router setup
├── server.ts     # server entry (SSR error wrapper)
└── start.ts      # app start configuration
supabase/         # Supabase configuration
assets/readme/    # README artwork (light/dark SVG)
docs/             # this documentation
```

The app route (`src/routes/index.tsx`) owns note state and composes the
panels; `src/components/ProductPage.tsx` is the scroll-driven product film
and `src/components/LearnMode.tsx` is Learn Markdown. See
[Product and Learn](product-and-learn.md).

## Data stays on the device

- Notes and settings live in **localStorage** under `zet.tel:*` keys. The
  original single-document keys are still mirrored from the active note, so
  texts and links from before the library existed keep working.
- Images live in **IndexedDB** and are referenced from Markdown as
  `zettel://img/<hash>`; inserted images carry size, alignment, alt text,
  caption and aspect ratio in the Markdown line.
- Nothing is uploaded unless the user shares a link or opens a room. If the
  browser refuses to save, zettel says so and offers a bundle export.
- The `.zet.json` bundle (notes, images, settings) is the backup and the
  way to move between devices. There is no account and no sync.

Compatibility rule: display name is **zettel**, but storage keys, share
link formats and image references keep their original spelling. Renaming
them would orphan existing notes and links, so they only change with a
migration that reads the old form.

## Share links and rooms

- A share link carries the text itself: `#s=` plus Base64 of the UTF-8
  text (gzipped `#s2=` when shorter), with an article or slideshow view
  parameter. Opening a share link, room, template or file always creates a
  **new** note; it never overwrites the reader's own notes.
- A room link (`#room=<id>`) relays one note live to everyone with the
  link through Supabase Realtime broadcast. It is deliberately simple: the
  whole text is broadcast and the **last writer wins**. No merge, no
  read-only link, anyone with the link can write.
- Images do not travel inside share links or rooms; a shared note shows
  labelled placeholders where embedded images were.

## Rendering safety

Notes are untrusted input — a share link is someone else's text — so the
preview is built to render, never to execute:

- Raw HTML in a note is shown as text, never executed.
- Link schemes are allowlisted.
- KaTeX runs without script trust; Mermaid runs in strict mode.
- Exports name what they could not carry: missing images become labelled
  placeholders, linked images are fetched only when their server allows
  it, and speaker notes never leak into reading or export surfaces
  unasked.

See [Security and audit](security-and-audit.md) for the dependency side.
