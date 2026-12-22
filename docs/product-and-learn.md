# Product page and Learn Markdown

Back to the [docs index](README.md) · [Repository README](../README.md)

## The product page is a film, not a demo

The [product page](https://zettel.jsz1.me/product) presents the whole
studio while scrolling. One persistent sheet transforms through ten scenes
instead of a top-to-bottom feature list, and there is deliberately no
try-it editor on the page: trying belongs in the app.

1. **Arrival** — the sheet and the one-line promise.
2. **Simulated typing** — Markdown appearing as plain text, then rendered.
3. **Four views** — Write, Split, Read and Live as labelled cards, with the
   Insert palette as a separate strip.
4. **Library** — notes, search, wiki links and tags.
5. **Simulated presentation** — a slide with rail, subtitles, timer, laser
   and ink.
6. **Maths, code, tables** — KaTeX, highlighted code and a table/chart card.
7. **Learn deck** — the eight Learn Markdown use cases.
8. **Export arc** — PDF, HTML, Markdown, PPTX, link and bundle.
9. **Privacy** — local storage counters; nothing uploaded by default.
10. **Finale** — a calm close with the way into the app.

Mechanics worth knowing when editing `src/components/ProductPage.tsx`:

- Native document scroll drives a smoothed progress value with hold
  moments; wheel and touch are not hijacked. The scene index, previous/next
  controls and the scrubber jump by scrolling.
- One hero element stands in front per scene; companions stay smaller,
  labelled and spatially separated, so every settled scene reads as a still
  frame without clipped or covered text.
- Narrow portrait widths (≤ 640 px) get their own choreography instead of a
  shrunken desktop fan: reserved zones for navigation/caption, stage, scene
  index and scrubber, stacked cards and grids, and extra compaction at
  short viewport heights so browser chrome cannot push controls into the
  stage.
- Reduced-motion scenes stand still. In dark mode the stage inverts while
  the sheets stay paper.
- All examples on the page are generic. No personal notes, no testimonials,
  no third-party brand names.

Validation state: desktop scenes and iPhone-portrait scenes were checked in
settled holds, light and dark, with no clipping or covered text. The final
measure for mobile rendering is a real Safari check on a phone, whose
browser chrome makes the viewport shorter than most test views; that check
is part of every product-page change, not a one-time event.

## Learn Markdown: start with a purpose

Learn Markdown opens with **“Start with a purpose”**: eight use cases, each
with an outcome, three steps, a collapsible starter preview, an
**Insert starter** action that creates the starter as a new note through
the normal insert path, and a paired guide.

| Use case  | Starter direction              |
| --------- | ------------------------------ |
| Lecture   | structured lecture notes       |
| Essay     | argument-first essay skeleton  |
| Talk      | slides from one text           |
| Research  | sources, claims and questions  |
| Meeting   | agenda, decisions, actions     |
| Poem      | lines, breaks and quiet layout |
| Portfolio | selected work with captions    |
| Exam prep | questions, answers, repetition |

Search finds the use cases as well as the guides. Inserting a starter never
overwrites an existing note.

## App controls: done and still open

The controls cleanup so far, in `src/routes/index.tsx` and the panels:

- The view switcher (Write / Split / Read / Live) is a labelled segmented
  control on desktop and mobile, with pressed states and titles that
  explain what each view — including Live — means. Persisted mode values
  are unchanged.
- Library and Insert triggers expose their expanded state.
- Snapshot naming is unified (“Snapshot now”), and the delete-snapshot
  button is labelled.
- Quick Open labels say what they do (“Share link…”, “Search & replace…”).

Still open from the controls audit — not done, and not claimed as done:

- Grouping the Insert menu.
- Pressed states for menu items that toggle.
- Toggle hints in the More menu.
- Templates naming.

## Known limitations

- Runnable Python loads from a CDN; an infinite loop hangs the tab.
- Rooms are last-writer-wins broadcast, not a merge (see
  [Architecture](architecture.md)).
- Images do not travel inside share links or rooms.
- Hand-typed images without a stored aspect ratio can show plate
  whitespace instead of their natural proportion.
