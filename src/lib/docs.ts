// Bundled in-app documentation. Three documents you can load as a page:
//   - GUIDE_BEGINNER  — gentle on-ramp for someone who has never written markdown
//   - GUIDE_ADVANCED  — math, code, mermaid, HTML, collaboration, exports
//   - GUIDE_CHEATSHEET — one-page reference

export const GUIDE_BEGINNER = `# Welcome to zet.tel

Zettel is a single page for writing. You type **markdown** on the left, and a
beautiful rendering appears on the right. Nothing is uploaded — everything
lives in your browser until you choose to export or share.

> New here? Read this page top-to-bottom. It only takes five minutes.

## 1 · The four views

Use the segmented control in the header to switch between:

- **Write** — just the editor.
- **Split** — editor + live preview, side by side. (Best on desktop.)
- **Read** — just the rendered page.
- **Live** — the rendered page. Tap a paragraph to edit it in place.
  Recommended on phones.

On mobile, **Live** is the default — you write in a single column and the
formatting renders as soon as you stop typing.

## 2 · Your first formatting

Type the symbols on the left, get the result on the right:

| You type | You get |
|---|---|
| \`# Title\` | a big heading |
| \`## Section\` | a section heading |
| \`**bold**\` | **bold** |
| \`*italic*\` | *italic* |
| \`~~strike~~\` | ~~strike~~ |
| \`> quote\` | a block quote |
| \`- item\` | • item |
| \`1. item\` | numbered list |
| \`- [ ] todo\` | a checkable task |
| \`[label](url)\` | a [link](https://zet.tel) |
| \`![alt](url)\` | an image |
| \`\\\`code\\\`\` | inline \`code\` |

## 3 · Headings make a table of contents

Start a line with one to six \`#\` characters:

\`\`\`md
# Title
## Big section
### Smaller section
\`\`\`

## 4 · Lists, quotes and dividers

\`\`\`md
- Apples
- Pears
  - Bartlett
  - Conference

1. First
2. Second

> A quote stands out from the rest of the page.

---
\`\`\`

## 5 · Saving, sharing and exporting

- **Autosave** — every keystroke is saved to this browser. You can keep
  many notes; ⌘K opens any of them, [[double brackets]] link notes,
  and #tags organise them.
- **Share link** — copies a link that contains this note's text. Opening
  one adds a note; it never overwrites the reader's own notes.
- **Export** — use *More → Export* for \`.md\`, \`.html\`, slides, or a
  typeset print layout (save as PDF in the print dialog).
- **Snapshot** — \`⇧⌘S\` saves a version you can restore later.

## 6 · What next?

Open *More → Templates* for ready-made layouts (meeting notes, daily journal,
spec, problem set, README). Or load the **Advanced guide** from the same menu
to learn about math, runnable Python, diagrams and live collaboration.

Happy writing. ✶
`;

export const GUIDE_ADVANCED = `# Advanced guide

Everything in *Beginner* still applies. This page covers the parts of zet.tel
that go beyond ordinary markdown.

## Math — KaTeX

Inline math uses single dollars: $E = mc^2$.
Display math uses double dollars on their own lines:

$$
\\int_{-\\infty}^{\\infty} e^{-x^{2}}\\,dx = \\sqrt{\\pi}
$$

You also get convenience macros: \\\\RR, \\\\NN, \\\\ZZ render as $\\RR$, $\\NN$, $\\ZZ$.

Toggle math on or off under *Settings → Markdown · LaTeX*.

## Code — syntax highlight + runnable Python

Fence a block with three backticks and a language:

\`\`\`ts
type Zettel<T> = { id: string; body: T };
const note: Zettel<string> = { id: "a1", body: "hi" };
\`\`\`

Python blocks get a **Run** button — the runtime loads from a CDN once,
then the code executes in your browser. Variables persist between blocks
in a session; an endless loop will hang the tab, so keep loops bounded:

\`\`\`python
import math
print("τ =", 2 * math.pi)
\`\`\`

Inline code uses single backticks: \`const x = 42\`.

## Diagrams — Mermaid

\`\`\`mermaid
flowchart LR
  A[Idea] --> B{Draft?}
  B -- yes --> C[Publish]
  B -- no  --> A
\`\`\`

Sequence, class, state, gantt and pie charts are supported — see
[mermaid.js.org](https://mermaid.js.org).

## Tables (GFM)

| Risk | Likelihood | Mitigation |
|---|---:|---|
| Data loss | low | Snapshots + export |
| Browser crash | medium | Autosave every keystroke |

## Footnotes, tasks, strikethrough

- [x] Done
- [ ] Pending
- ~~Cancelled~~

Footnotes [^1] are handy for citations.

[^1]: Like this one.

## Highlighting and safety

\`==highlight==\` marks ==the point==. Raw HTML is shown as text, never
executed — a shared link must not be able to run script in your browser.

## Images

Images insert immediately — no dialog first. Drop, paste, pick several
at once, or add one from a URL (*Insert → Image from URL…*, embedded on
this device or linked, your choice with the trade-offs stated). It works
while writing, in Read and Live, and on a slide in Present.

Click an image (or put the caret in its line) for size, alignment, alt
text, caption, edit, replace and remove. The layout lives in the text:

\`![Alt text](… "Caption"){width=60% align=center}\`

Alt text is what a screen reader says; the caption is what everyone
sees. They are separate on purpose. Widths: \`small\`, \`medium\`,
\`large\`, \`full\`, a percent, or pixels. Inserted images also carry
their measured proportion — \`{ratio=1600x900}\` — so the exact box is
reserved before the image loads and the page never jumps. Writing
\`ratio=3/1\` or \`ratio=3:1\` by hand means the same; size, alignment
and caption changes keep it.

Embedded images are stored on this device and travel in file exports
(HTML, print, markdown, bundle, .pptx) — not in share links or rooms,
where readers see a placeholder with the alt text. Linked images load
from their server every time the note opens. A huge photo stays as it
is unless you accept the shrink offer.

## Slides that lay themselves out

Write what you want to say; leave the slides to the text. A line of
three dashes starts a slide, and recognisable shapes get a layout: a
title slide, text beside an image (image first = image left), a full
image with a caption line, two columns from two \`###\` groups, a big
quote, code, a table, a chart, a large list. Anything mixed keeps the
centred flow it always had. The overview names each layout, and the
same layout drives the stage, slides HTML/PDF and the .pptx.

- **Override** per slide: \`<!-- layout: split-left -->\` (also
  \`title\`, \`image-full\`, \`two-column\`, \`quote\`, \`code\`,
  \`table\`, \`chart\`, \`list\`, \`title-text\`, \`stack\`, \`auto\`),
  or *Insert → Slide layout…*. \`<!-- column -->\` splits two columns
  by hand. An impossible or unknown layout falls back to automatic.
- **Titles deck** (*Insert* or the presenter menu): headings become
  slides, paragraphs become speaker notes, lists/images/tables stay
  on the slide. Off by default; existing decks are never reinterpreted.
- **Themes**: one tap in the presenter menu — Paper, Evening, Gold
  wash, Sage. Same words, different stage; exports follow.
- **Charts**: a \`chart\` code fence with \`label, value\` rows, or a
  two-column table with \`<!-- layout: chart -->\`.
- **Long slides** scroll at reading size instead of shrinking; the
  overview marks them *long*.
- **Speaker notes** (\`<!-- notes: … -->\`) show in the presenter,
  as subtitles if you switch them on, and in the .pptx notes field.
  They never appear on a slide. In a code block they are just code.

A share link can be copied **as an article** (read view) or **as a
slideshow** (present, notes as subtitles).

## Live collaboration

Open *More → Start room* to get a link. While the room is open, the text
is relayed through a realtime server and the **last writer wins** — there
is no merge, so take turns in the same paragraph. Anyone with the link can
write; there is no read-only link. You will see coloured live cursors and
the participant count in the header.

Set your display name under *Settings → Collaboration*.

## Exports

| Format | Best for |
|---|---|
| \`.md\` | Git, other markdown tools |
| \`.html\` | Posting on the web, email |
| Print / PDF | Printing, sharing a polished deliverable |
| \`.zet.json\` | Full bundle: all notes, images, settings, history |

Print uses a typographic A4 layout with an optional cover page; choose
“Save as PDF” in the print dialog.

## Keyboard shortcuts

| | |
|---|---|
| Quick open | ⌘K |
| Search & replace | ⇧⌘F |
| New note | ⌥⌘N |
| Cycle write · split · read · live | ⌥⌘P |
| Download \`.md\` | ⌘S |
| Print / PDF | ⇧⌘P |
| Bold / italic | ⌘B / ⌘I |
| Insert link | ⇧⌘K |
| Snapshot version | ⇧⌘S |
| Focus mode | ⌘. |
| Typewriter mode | ⌥⌘T |
`;

export const GUIDE_CHEATSHEET = `# Markdown cheatsheet

A one-page reference. Copy what you need.

## Headings
\`\`\`md
# H1
## H2
### H3
\`\`\`

## Emphasis
\`**bold**\` · \`*italic*\` · \`~~strike~~\` · \`\\\`code\\\`\`

## Lists
\`\`\`md
- bullet
  - nested

1. first
2. second

- [ ] todo
- [x] done
\`\`\`

## Links & images
\`\`\`md
[label](https://example.com)
![alt](https://example.com/img.png)
![alt](… "Caption"){width=60% align=center}
\`\`\`

## Slides
\`\`\`md
# Title slide
A subtitle.

---

## Text beside an image

- one point
- another

![alt](… "Caption")

<!-- notes: only the presenter sees this -->
<!-- layout: split-right -->
\`\`\`

Headings can be the slides and paragraphs the notes:
*Insert → Titles as slides, paragraphs as notes*.

## Chart
\`\`\`md
\`\`\`chart
Apples, 12
Pears, 7
\`\`\`
\`\`\`

## Quote & rule
\`\`\`md
> quote

---
\`\`\`

## Tables
\`\`\`md
| col 1 | col 2 |
|------:|:------|
|     1 | one   |
\`\`\`

## Code
\`\`\`md
\\\`\\\`\\\`ts
const x: number = 1;
\\\`\\\`\\\`
\`\`\`

## Math
\`\`\`md
Inline $E = mc^2$ · Block:
$$ \\int_0^1 x\\,dx = \\tfrac12 $$
\`\`\`

## Diagram
\`\`\`md
\\\`\\\`\\\`mermaid
flowchart LR
  A --> B
\\\`\\\`\\\`
\`\`\`
`;
