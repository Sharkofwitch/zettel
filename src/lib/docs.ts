// Bundled in-app documentation. Three documents you can load as a page:
//   - GUIDE_BEGINNER  — gentle on-ramp for someone who has never written markdown
//   - GUIDE_ADVANCED  — math, code, mermaid, HTML, collaboration, exports
//   - GUIDE_CHEATSHEET — one-page reference

export const GUIDE_BEGINNER = `# Welcome to zet.tel

Zettel is a single page for writing. You type **markdown** on the left, and a
beautiful rendering appears on the right. Nothing is uploaded — everything
lives in your browser until you choose to export or share.

> New here? Read this page top-to-bottom. It only takes five minutes.

## 1 · The three views

Use the segmented control in the header to switch between:

- **Write** — just the editor.
- **Split** — editor + live preview, side by side. (Best on desktop.)
- **Read** — just the rendered page.
- **Live** — what-you-see-is-what-you-get. Tap to edit, blur to preview.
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

- **Autosave** — every keystroke is saved to this browser.
- **Share link** — the *Share* button copies a link that contains your text.
- **Export** — use *More → Export* for \`.md\`, \`.html\` or a beautifully
  typeset \`.pdf\`.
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

Python blocks get a **Run** button — the code executes in your browser via
Pyodide, no server needed:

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

## Inline HTML

When markdown isn't enough you can drop raw HTML in:

<details>
  <summary>Click to expand</summary>

  Anything inside here renders as HTML, including <kbd>⌘K</kbd>, <mark>marks</mark>,
  and tables with custom styling.
</details>

## Images

Three ways to add an image:

1. **Paste** — copy any image, hit ⌘V in the editor.
2. **Drop** — drag a file anywhere on the page.
3. **Pick** — *More → Insert image…* or the 🖼 toolbar button.

Each image opens in an editor where you can crop, rotate, flip and tune
brightness / contrast before it lands in the document. Images are stored
locally and referenced by content hash, so exports stay self-contained.

## Live collaboration

Open *More → Start collaboration* to get a link. Anyone who opens it joins
your document over peer-to-peer WebRTC — no account, no server. You'll see:

- Coloured **live cursors** in the editor.
- A **Live · N** chip in the header with the participant count.
- The transport in use (\`tabs\` for same-browser, \`p2p\` across devices).

Set your display name under *Settings → Collaboration*.

## Exports

| Format | Best for |
|---|---|
| \`.md\` | Git, other markdown tools |
| \`.html\` | Posting on the web, email |
| \`.pdf\` | Printing, sharing a polished deliverable |
| \`.zet.json\` | Full workspace bundle (text + versions + settings) |

PDF export uses a typographic A4 layout with a cover page, page numbers and
serif body type.

## Keyboard shortcuts

| | |
|---|---|
| Cycle write · split · read · live | ⌘P |
| Export \`.md\` | ⌘S |
| Export \`.pdf\` | ⇧⌘P |
| Bold / italic | ⌘B / ⌘I |
| Copy share link | ⌘K |
| Snapshot version | ⇧⌘S |
| Focus mode | ⌘. |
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
