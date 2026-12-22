// Slides from one text, and the single PowerPoint export.
// A line of three dashes starts a new slide — but never inside a
// fenced code block, and never as a setext heading underline.
// Speaker notes live in <!-- notes: ... --> comments: they are
// shown to the presenter and written into the .pptx notes field,
// never onto the slide itself. Layout comes from slide-layout.ts:
// one classification drives stage, overview, slides HTML and the
// .pptx geometry below, so what the overview shows is what exports.

import { resolveToDataUrl } from "./image-store";
import {
  classifySlide,
  displayBody,
  extractNotes,
  slideBlocks,
  withLayoutDirective,
  type ClassifiedSlide,
  type SlideBlock,
  type SlideLayoutName,
} from "./slide-layout";
import { chartFromTable, parseChartData } from "./chart";
import type PptxGenJS from "pptxgenjs";

type PptxTextOptions = PptxGenJS.TextPropsOptions;
type PptxHAlign = PptxGenJS.HAlign;

export type SlideTheme = "paper" | "evening" | "gold" | "sage";
export const SLIDE_THEMES: { id: SlideTheme; label: string }[] = [
  { id: "paper", label: "Paper" },
  { id: "evening", label: "Evening" },
  { id: "gold", label: "Gold wash" },
  { id: "sage", label: "Sage" },
];
const THEME_COLORS: Record<SlideTheme, { bg: string; ink: string; muted: string; codeBg: string }> =
  {
    paper: { bg: "F7F2E9", ink: "2B2620", muted: "7A6F5F", codeBg: "F5EDDC" },
    evening: { bg: "171410", ink: "F0E8D8", muted: "BCAE97", codeBg: "262019" },
    gold: { bg: "F3E7CF", ink: "33291A", muted: "6F5C3D", codeBg: "EEE0C2" },
    sage: { bg: "EEF0E6", ink: "2C3324", muted: "5D6850", codeBg: "E3E8D4" },
  };

/** The titles deck rule, opt-in per note with
 *  <!-- slides: titles -->: headings become slides, paragraphs
 *  become speaker notes, and everything else (lists, images,
 *  tables, code, quotes) stays on the slide. Writing first —
 *  the layout follows the words, no text boxes to push around.
 *  Without the directive nothing changes, so existing decks are
 *  never reinterpreted. */
export function hasTitlesDirective(source: string): boolean {
  // Fence-safe enough: the directive is a comment on its own line
  // outside code; a fenced mention documents it, not sets it.
  let inFence = false;
  for (const line of source.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    if (!inFence && /^\s*<!--\s*slides:\s*titles\s*-->\s*$/.test(line)) return true;
  }
  return false;
}

export function withTitlesDirective(source: string, on: boolean): string {
  const without = source.replace(/^[ \t]*<!--\s*slides:\s*titles\s*-->[ \t]*\n?/m, "");
  return on ? `<!-- slides: titles -->\n${without.replace(/^\n+/, "")}` : without;
}

function titlesDeckChunks(source: string): string[] | null {
  if (!hasTitlesDirective(source)) return null;
  const withoutDirective = withTitlesDirective(source, false);
  const blocks = slideBlocks(withoutDirective);
  if (!blocks.some((b) => b.kind === "heading" && (b.level ?? 9) <= 2)) return null;
  const chunks: { content: string[]; notes: string[] }[] = [];
  let current: { content: string[]; notes: string[] } | null = null;
  const ensure = () => {
    if (!current) {
      current = { content: [], notes: [] };
      chunks.push(current);
    }
    return current;
  };
  for (const block of blocks) {
    if (block.kind === "heading" && (block.level ?? 9) <= 2) {
      current = { content: [block.source], notes: [] };
      chunks.push(current);
    } else if (block.kind === "paragraph" && /^<!--\s*(layout|notes?):/.test(block.source.trim())) {
      // Directives and explicit notes keep their meaning; they are
      // not paragraphs the speaker reads aloud.
      ensure().content.push(block.source);
    } else if (block.kind === "paragraph") {
      // The paragraph is what the speaker says; the slide keeps
      // the title and the evidence.
      ensure().notes.push(block.text);
    } else if (block.kind !== "column-break" && block.kind !== "rule") {
      ensure().content.push(block.source);
    }
  }
  return chunks
    .filter((c) => c.content.length || c.notes.length)
    .map((c) => {
      const notes = c.notes.length
        ? `\n\n<!-- notes: ${c.notes.join("\n\n").replace(/-->/g, "—>")} -->`
        : "";
      return `${c.content.join("\n\n")}${notes}`.trim();
    });
}

export { extractNotes };

export type Slide = {
  title: string;
  /** Display body: notes, directives and column markers removed. */
  body: string;
  notes: string;
  /** Raw chunk, metadata included — the classification input. */
  raw: string;
  classified: ClassifiedSlide;
  /** Exact source range of this slide in the note, when known. */
  sourceStart?: number;
  sourceEnd?: number;
  sourceMode?: SlideSourceMode;
};

export function splitSlides(source: string, autoLayout = true): Slide[] {
  const titlesChunks = titlesDeckChunks(source);
  if (titlesChunks) {
    const ranges = slideSourceChunks(source);
    return titlesChunks.map((raw, i) => {
      const classified = classifySlide(raw, autoLayout);
      return {
        title:
          classified.title?.text ||
          classified.blocks.find((b) => b.kind === "heading")?.text ||
          `Slide ${i + 1}`,
        body: displayBody(classified.body),
        notes: classified.notes,
        raw,
        classified,
        sourceStart: ranges[i]?.start,
        sourceEnd: ranges[i]?.end,
        sourceMode: ranges[i]?.mode,
      };
    });
  }
  const lines = source.split("\n");
  const chunks: string[][] = [[]];
  let inFence = false;
  let sawBreak = false;
  lines.forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const isBreak =
      !inFence &&
      /^\s*---\s*$/.test(line) &&
      // Setext underline: directly under a text line it is a heading.
      !(i > 0 && lines[i - 1].trim() !== "" && !/^\s*(#|>|[-*+]|\d+\.|\|)/.test(lines[i - 1]));
    if (isBreak) {
      sawBreak = true;
      chunks.push([]);
    } else {
      chunks[chunks.length - 1].push(line);
    }
  });

  // An explicit empty slide between two breaks is a deliberate
  // pause and stays; leading/trailing empties are discarded, so
  // the slide count matches the breaks the writer typed.
  let raws = chunks
    .map((c, i) => ({
      raw: c.join("\n"),
      keep: c.join("\n").trim() !== "" || (sawBreak && i > 0 && i < chunks.length - 1),
    }))
    .filter((c) => c.keep)
    .map((c) => c.raw.trim());
  if (!sawBreak && raws.length === 1 && raws[0]) {
    // No explicit breaks: fall back to one slide per H1/H2, but only
    // when there are several — a single heading is one slide. The
    // split is fence-aware: a heading inside code is code.
    const byHeading: string[] = [];
    let current: string[] = [];
    let fence = false;
    for (const line of raws[0].split("\n")) {
      if (/^\s*(```|~~~)/.test(line)) fence = !fence;
      if (!fence && /^#{1,2}\s+/.test(line) && current.some((l) => l.trim())) {
        byHeading.push(current.join("\n").trim());
        current = [line];
      } else {
        current.push(line);
      }
    }
    if (current.some((l) => l.trim())) byHeading.push(current.join("\n").trim());
    if (byHeading.length > 1) raws = byHeading;
  }
  if (!raws.length) raws = [source.trim() || "# Untitled"];

  const ranges = slideSourceChunks(source);
  return raws.map((raw, i) => {
    const classified = classifySlide(raw, autoLayout);
    const title =
      classified.title?.text ||
      classified.blocks.find((b) => b.kind === "heading")?.text ||
      `Slide ${i + 1}`;
    return {
      title,
      body: displayBody(classified.body),
      notes: classified.notes,
      raw,
      classified,
      sourceStart: ranges[i]?.start,
      sourceEnd: ranges[i]?.end,
      sourceMode: ranges[i]?.mode,
    };
  });
}

export type SlideSourceMode = "breaks" | "headings" | "titles" | "single";

export type SlideSourceChunk = {
  index: number;
  /** Character offsets into the full note source. */
  start: number;
  end: number;
  /** Exact Markdown of this slide, directives and notes included. */
  raw: string;
  /** Text between the previous chunk and this one (a --- line,
   *  the titles directive, blank lines) — never edited here. */
  separatorBefore: string;
  mode: SlideSourceMode;
};

function lineOffsets(source: string): { lines: string[]; starts: number[] } {
  const lines = source.split("\n");
  const starts: number[] = [];
  let at = 0;
  for (const line of lines) {
    starts.push(at);
    at += line.length + 1;
  }
  return { lines, starts };
}

function breakLineIndexes(lines: string[]): number[] {
  const out: number[] = [];
  let inFence = false;
  lines.forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const isBreak =
      !inFence &&
      /^\s*---\s*$/.test(line) &&
      !(i > 0 && lines[i - 1].trim() !== "" && !/^\s*(#|>|[-*+]|\d+\.|\|)/.test(lines[i - 1]));
    if (isBreak) out.push(i);
  });
  return out;
}

function headingLineIndexes(lines: string[], fromLine = 0): number[] {
  const out: number[] = [];
  let inFence = false;
  lines.forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    if (i >= fromLine && !inFence && /^#{1,2}\s+/.test(line)) out.push(i);
  });
  return out;
}

/** Stable source ranges for every slide, in splitSlides order.
 *  Replacing one chunk's raw text leaves every other byte of the
 *  note untouched — separators, other slides, trailing blanks. */
export function slideSourceChunks(source: string): SlideSourceChunk[] {
  const { lines, starts } = lineOffsets(source);
  const endOfLine = (i: number) => (i + 1 < lines.length ? starts[i + 1] : source.length);
  const mk = (
    ranges: { startLine: number; endLine: number }[],
    mode: SlideSourceMode,
  ): SlideSourceChunk[] =>
    ranges.map((r, index) => {
      const start = starts[r.startLine] ?? source.length;
      const end = r.endLine > r.startLine ? endOfLine(r.endLine - 1) : start;
      const prevEnd =
        index === 0
          ? 0
          : (() => {
              const prev = ranges[index - 1];
              return prev.endLine > prev.startLine
                ? endOfLine(prev.endLine - 1)
                : starts[prev.startLine];
            })();
      return {
        index,
        start,
        end,
        raw: source.slice(start, end),
        separatorBefore: source.slice(prevEnd, start),
        mode,
      };
    });

  if (hasTitlesDirective(source)) {
    const directiveLine = lines.findIndex((l) => /^\s*<!--\s*slides:\s*titles\s*-->\s*$/.test(l));
    const headings = headingLineIndexes(lines, directiveLine + 1);
    if (headings.length) {
      const ranges: { startLine: number; endLine: number }[] = [];
      const preambleStart = directiveLine + 1;
      if (lines.slice(preambleStart, headings[0]).join("\n").trim() !== "") {
        ranges.push({ startLine: preambleStart, endLine: headings[0] });
      }
      headings.forEach((h, i) => {
        ranges.push({ startLine: h, endLine: headings[i + 1] ?? lines.length });
      });
      return mk(ranges, "titles");
    }
  }

  const breaks = breakLineIndexes(lines);
  if (breaks.length) {
    const startsL = [0, ...breaks.map((b) => b + 1)];
    const endsL = [...breaks, lines.length];
    const ranges = startsL
      .map((startLine, i) => ({ startLine, endLine: endsL[i], i }))
      .filter(
        (r) =>
          lines.slice(r.startLine, r.endLine).join("\n").trim() !== "" ||
          (r.i > 0 && r.i < startsL.length - 1),
      )
      .map(({ startLine, endLine }) => ({ startLine, endLine }));
    return mk(ranges.length ? ranges : [{ startLine: 0, endLine: lines.length }], "breaks");
  }

  const headings = headingLineIndexes(lines);
  if (
    headings.length > 1 ||
    (headings.length === 1 && lines.slice(0, headings[0]).join("\n").trim() !== "")
  ) {
    const ranges: { startLine: number; endLine: number }[] = [];
    if (headings[0] > 0 && lines.slice(0, headings[0]).join("\n").trim() !== "") {
      ranges.push({ startLine: 0, endLine: headings[0] });
    }
    headings.forEach((h, i) => {
      ranges.push({ startLine: h, endLine: headings[i + 1] ?? lines.length });
    });
    if (ranges.length > 1) return mk(ranges, "headings");
  }

  return mk([{ startLine: 0, endLine: lines.length }], "single");
}

/** Replace exactly one slide chunk; everything outside its range
 *  stays byte-for-byte identical.
 *
 *  Separator guard: the chunk range ends where the next separator
 *  (a --- line, or the next heading) begins, and the chunk's own
 *  trailing blank line is part of the editable text. Without a
 *  guard, appending at the end of the chunk — or select-all and
 *  retype without a trailing newline — glues the last edited line
 *  onto the separator: "text---" is no break at all, and a text
 *  line directly above --- turns it into a setext heading underline.
 *  Either way the following slides silently merge into this one.
 *  So whenever anything follows the chunk, the replacement is
 *  terminated with a blank line; the separator and every later
 *  slide survive any edit of this chunk, paste included. */
export function replaceSlideChunk(source: string, index: number, nextRaw: string): string {
  const chunk = slideSourceChunks(source)[index];
  if (!chunk) return source;
  let raw = nextRaw;
  if (chunk.end < source.length && !raw.endsWith("\n\n")) {
    raw += raw.endsWith("\n") ? "\n" : "\n\n";
  }
  return source.slice(0, chunk.start) + raw + source.slice(chunk.end);
}

/** Should the workbench draft be replaced by the chunk's raw text?
 *  Only for a genuine outside change (layout, split, undo, slide
 *  switch). The echo of the user's own typing never replaces the
 *  draft — in particular not a whitespace-only variant of it: the
 *  separator guard appends blank lines to the stored chunk, and
 *  a draft ending in "- " (bullet just started) must keep its
 *  trailing space, or the next characters glue onto the dash
 *  ("-Delta"). Exact user text wins over trimmed chunk text. */
export function chunkDraftSync(
  draftText: string,
  chunkRaw: string,
  emittedRaw: string | null,
): boolean {
  if (draftText === chunkRaw) return false;
  if (emittedRaw !== null && emittedRaw === chunkRaw) return false;
  // Guard-only difference: stored chunk is the draft plus the
  // separator guard's blank lines (or the reverse after a sync).
  if (chunkRaw.startsWith(draftText) && chunkRaw.slice(draftText.length).trim() === "")
    return false;
  if (draftText.startsWith(chunkRaw) && draftText.slice(chunkRaw.length).trim() === "")
    return false;
  // Whitespace-only difference (trailing space after a bullet
  // dash, trailing blank lines): never overwrite exact user text
  // with a trimmed variant.
  if (draftText.trimEnd() === chunkRaw.trimEnd()) return false;
  return true;
}

/** Which slide chunk a character offset falls into — used to open
 *  the workbench on the first slide of a just-inserted starter,
 *  wherever in the note it landed. Offsets inside a separator
 *  belong to the slide after it. */
export function slideIndexAtOffset(source: string, offset: number): number {
  const chunks = slideSourceChunks(source);
  let found = 0;
  chunks.forEach((c, i) => {
    if (offset >= c.start - c.separatorBefore.length) found = i;
  });
  return Math.min(found, Math.max(chunks.length - 1, 0));
}

/** Find where a rendered block's text lives in the slide's raw
 *  Markdown, for click-to-edit. Rendered text has whitespace
 *  collapsed and markup stripped, so the search runs on a
 *  whitespace-collapsed copy with an index map back to raw
 *  offsets — searching the collapsed string and using its index
 *  in the raw text lands the caret lines away from the block.
 *  Returns -1 when nothing matches. */
export function findBlockOffset(raw: string, renderedText: string): number {
  const needle = renderedText.trim().replace(/\s+/g, " ").slice(0, 48);
  if (!needle) return -1;
  let flat = "";
  const map: number[] = [];
  let pendingSpace = -1;
  for (let i = 0; i < raw.length; i++) {
    if (/\s/.test(raw[i])) {
      if (flat && pendingSpace < 0) pendingSpace = i;
    } else {
      if (pendingSpace >= 0) {
        flat += " ";
        map.push(pendingSpace);
        pendingSpace = -1;
      }
      flat += raw[i];
      map.push(i);
    }
  }
  const tries = [needle, needle.split(" ").slice(0, 4).join(" "), needle.split(" ")[0]];
  for (const t of tries) {
    if (!t) continue;
    // Word-boundary match: a bare substring search finds "not"
    // inside "<!-- note: … -->" and lands the caret in a comment.
    let from = 0;
    for (;;) {
      const at = flat.indexOf(t, from);
      if (at < 0) break;
      const before = at === 0 ? " " : flat[at - 1];
      const after = at + t.length >= flat.length ? " " : flat[at + t.length];
      if (/[\s#>\-*+|]/.test(before) && /[\s.,;:!?)\]]/.test(after)) return map[at];
      from = at + 1;
    }
  }
  return -1;
}

/** Caret offset for a click inside one rendered text node (from
 *  caretRangeFromPoint): the node's own text identifies the block
 *  — a subtitle click carries the subtitle's text node, never the
 *  title's — and the click offset inside the node carries over.
 *  Element-based lookup alone can land on a container whose text
 *  starts with the title, which put subtitle clicks on the title
 *  line. Returns -1 when the node text is not in the raw slide. */
export function clickTextOffset(raw: string, nodeText: string, nodeOffset: number): number {
  const lead = nodeText.length - nodeText.trimStart().length;
  const at = findBlockOffset(raw, nodeText);
  if (at < 0) return -1;
  const within = Math.max(0, Math.min(nodeOffset - lead, nodeText.trim().length));
  return Math.min(at + within, raw.length);
}

/** Write or remove the layout directive inside one slide chunk.
 *  Auto removes the directive; a named layout writes it where the
 *  classifier for this mode will read it (under the heading in a
 *  titles deck, at the top otherwise). */
export function setChunkLayout(
  raw: string,
  mode: SlideSourceMode,
  layout: SlideLayoutName | "auto",
): string {
  const without = raw.replace(/^[ \t]*<!--\s*layout:\s*[a-z-]+\s*-->[ \t]*\n?/gim, "");
  if (layout === "auto") return without;
  const directive = `<!-- layout: ${layout} -->`;
  if (mode === "titles") {
    const lines = without.split("\n");
    const headingAt = lines.findIndex((l) => /^#{1,2}\s+/.test(l));
    if (headingAt >= 0) {
      return [...lines.slice(0, headingAt + 1), directive, ...lines.slice(headingAt + 1)].join(
        "\n",
      );
    }
  }
  return `${directive}\n${without.replace(/^\n+/, "")}`;
}

/** Append an image to one slide's chunk of the source text,
 *  returning the new full text. Used by drop/paste in Present:
 *  the only write the presenter makes, explicit and undoable by
 *  restoring the previous text. Slide indexes follow splitSlides
 *  with explicit breaks; without breaks the image goes to the end
 *  of the note (the heading fallback has no stable chunk edges). */
export function appendImageToSlide(
  source: string,
  slideIndex: number,
  imageMarkdown: string,
): string {
  if (hasTitlesDirective(source)) {
    const lines = source.split("\n");
    let seen = -1;
    let inFence = false;
    for (let i = 0; i < lines.length; i++) {
      if (/^\s*(```|~~~)/.test(lines[i])) inFence = !inFence;
      if (!inFence && /^#{1,2}\s+/.test(lines[i].trim())) {
        seen++;
        if (seen === slideIndex) {
          return [...lines.slice(0, i + 1), "", imageMarkdown, ...lines.slice(i + 1)].join("\n");
        }
      }
    }
    return `${source.replace(/\s+$/, "")}\n\n${imageMarkdown}\n`;
  }
  const lines = source.split("\n");
  const breakAt: number[] = [];
  let inFence = false;
  lines.forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const isBreak =
      !inFence &&
      /^\s*---\s*$/.test(line) &&
      !(i > 0 && lines[i - 1].trim() !== "" && !/^\s*(#|>|[-*+]|\d+\.|\|)/.test(lines[i - 1]));
    if (isBreak) breakAt.push(i);
  });
  if (!breakAt.length) {
    return `${source.replace(/\s+$/, "")}\n\n${imageMarkdown}\n`;
  }
  // Chunk boundaries in splitSlides order (leading/trailing empty
  // chunks discarded, explicit blanks kept).
  const starts = [0, ...breakAt.map((b) => b + 1)];
  const ends = [...breakAt, lines.length];
  const kept = starts
    .map((start, i) => ({ start, end: ends[i], i }))
    .filter(
      (c) =>
        lines.slice(c.start, c.end).join("\n").trim() !== "" ||
        (c.i > 0 && c.i < starts.length - 1),
    );
  const chunk = kept[Math.min(slideIndex, kept.length - 1)];
  if (!chunk) return `${source.replace(/\s+$/, "")}\n\n${imageMarkdown}\n`;
  // Insert before trailing blank lines of the chunk, after its
  // last content line — notes stay attached to the slide either way.
  let insertAt = chunk.end;
  while (insertAt > chunk.start && lines[insertAt - 1].trim() === "") insertAt--;
  const before = lines.slice(0, insertAt).join("\n");
  const after = lines.slice(insertAt).join("\n");
  return `${before}\n\n${imageMarkdown}\n${after ? `\n${after}` : ""}`;
}

async function imageData(src: string): Promise<string | null> {
  if (src.startsWith("zettel://")) {
    return resolveToDataUrl(src).catch(() => null);
  }
  if (src.startsWith("data:")) return src;
  if (/^https?:\/\//i.test(src)) {
    // Linked images are fetched for the export; a CORS or network
    // failure becomes a named placeholder plus a warning, never a
    // silently missing picture.
    try {
      const res = await fetch(src);
      if (!res.ok) return null;
      const blob = await res.blob();
      if (!blob.type.startsWith("image/")) return null;
      return await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result ?? ""));
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }
  return null;
}

const GOLD = "B08D4F";

/** The one PowerPoint export, used by the editor and the presenter.
 *  Geometry mirrors the stage zones (1120×630 → 13.33×7.5 in).
 *  Returns honest warnings: images that could not be fetched,
 *  diagrams/math that travel as named placeholders, slides whose
 *  text overflows its zone. Code travels without syntax colours. */
export async function exportPptx(
  source: string,
  filename: string,
  autoLayout = true,
  theme: SlideTheme = "paper",
): Promise<{ warnings: string[] }> {
  const themeColors = THEME_COLORS[theme];
  const warnings: string[] = [];
  const mod = await import("pptxgenjs");
  // The ESM build exposes the constructor as the default export;
  // the fallback keeps the CJS-interop shape working.
  const PptxGenJS = mod.default ?? (mod as unknown as typeof mod.default);
  const pptx = new PptxGenJS();
  pptx.title = filename.replace(/\.md$/i, "");
  pptx.author = "zettel";
  pptx.layout = "LAYOUT_WIDE"; // 13.33 × 7.5 in

  const slides = splitSlides(source, autoLayout);

  for (const [index, s] of slides.entries()) {
    const c = s.classified;
    const slide = pptx.addSlide();
    slide.background = { color: themeColors.bg };
    const n = index + 1;
    if (c.long) warnings.push(`Slide ${n} is long — its text may overflow the slide.`);

    const addText = (text: string, opts: PptxTextOptions) => {
      if (!text.trim()) return;
      slide.addText(text, { fontFace: "Georgia", color: themeColors.ink, valign: "top", ...opts });
    };

    const blockText = (b: SlideBlock): string => {
      if (b.kind === "list") {
        return (b.items ?? [])
          .map((item, i) => (b.ordered ? `${i + 1}. ${item}` : `• ${item}`))
          .join("\n");
      }
      if (b.kind === "image") return "";
      return b.text;
    };

    /** Stack blocks as text boxes inside a zone; returns end y. */
    const stackBlocks = (
      blocks: SlideBlock[],
      zone: { x: number; y: number; w: number; h: number },
      baseSize: number,
      opts: { color?: string; align?: PptxHAlign } = {},
    ): number => {
      let y = zone.y;
      for (const b of blocks) {
        if (y > zone.y + zone.h) {
          warnings.push(`Slide ${n}: some text did not fit its zone.`);
          break;
        }
        if (b.kind === "chart" || (b.kind === "table" && c.layout === "chart")) {
          const data = b.kind === "chart" ? parseChartData(b.text) : chartFromTable(b.rows);
          if (data) {
            const h = Math.min(4.6, zone.y + zone.h - y);
            slide.addChart(
              "bar",
              [
                {
                  name: data.title ?? "Values",
                  labels: data.rows.map((r) => r.label),
                  values: data.rows.map((r) => r.value),
                },
              ],
              {
                x: zone.x,
                y,
                w: zone.w,
                h,
                barDir: "bar",
                chartColors: [GOLD],
                catAxisLabelColor: themeColors.ink,
                valAxisLabelColor: themeColors.muted,
                dataLabelColor: themeColors.ink,
                showValue: true,
                showLegend: false,
                showTitle: !!data.title,
                title: data.title ?? "",
                titleColor: themeColors.ink,
              },
            );
            y += h + 0.2;
            continue;
          }
          warnings.push(`Slide ${n}: chart data was not readable — source text written instead.`);
        }
        if (b.kind === "table" && b.rows) {
          const rows = b.rows.map((r, ri) =>
            r.map((cell) => ({
              text: cell,
              options: {
                bold: ri === 0,
                fontFace: "Georgia",
                fontSize: Math.round(16 * c.scale),
                color: themeColors.ink,
              },
            })),
          );
          const h = Math.min(0.42 * rows.length, zone.y + zone.h - y);
          slide.addTable(rows, {
            x: zone.x,
            y,
            w: zone.w,
            h,
            border: { type: "solid", color: "D8CBB2", pt: 0.75 },
          });
          y += h + 0.25;
          continue;
        }
        if (b.kind === "diagram" || b.kind === "math") {
          const label =
            b.kind === "diagram"
              ? "[diagram — see the note for the rendered version]"
              : `[math: ${b.text.replace(/\s+/g, " ").slice(0, 120)}]`;
          warnings.push(
            `Slide ${n}: ${b.kind === "diagram" ? "a diagram" : "display math"} travels as a placeholder in .pptx.`,
          );
          addText(label, {
            x: zone.x,
            y,
            w: zone.w,
            h: 0.6,
            fontSize: 16,
            italic: true,
            color: themeColors.muted,
            align: opts.align ?? "left",
          });
          y += 0.75;
          continue;
        }
        if (b.kind === "code") {
          const lines = b.text.split("\n");
          const h = Math.min(lines.length * 0.3 + 0.3, zone.y + zone.h - y);
          slide.addShape("rect", {
            x: zone.x,
            y,
            w: zone.w,
            h,
            fill: { color: themeColors.codeBg },
            line: { color: "D8CBB2", pt: 0.75 },
          });
          addText(b.text, {
            x: zone.x + 0.2,
            y: y + 0.12,
            w: zone.w - 0.4,
            h: h - 0.2,
            fontSize: Math.round(15 * c.scale),
            fontFace: "Consolas",
          });
          y += h + 0.2;
          continue;
        }
        const text = blockText(b);
        if (!text.trim()) continue;
        const size =
          b.kind === "heading"
            ? Math.round((b.level === 1 ? 44 : b.level === 2 ? 34 : 26) * c.scale)
            : b.kind === "quote"
              ? Math.round(30 * c.scale)
              : Math.round(baseSize * c.scale);
        const charsPerLine = Math.max(18, Math.floor((zone.w * 72) / (size * 0.52)));
        const estLines = text
          .split("\n")
          .reduce((sum, l) => sum + Math.max(1, Math.ceil(l.length / charsPerLine)), 0);
        const h = Math.min(estLines * (size / 54) + 0.18, zone.y + zone.h - y);
        addText(text, {
          x: zone.x,
          y,
          w: zone.w,
          h,
          fontSize: size,
          bold: b.kind === "heading",
          italic: b.kind === "quote",
          color: opts.color ?? themeColors.ink,
          align: opts.align ?? "left",
          paraSpaceAfter: 6,
        });
        y += h + 0.12;
      }
      return y;
    };

    const addImageBlock = async (
      b: SlideBlock,
      zone: { x: number; y: number; w: number; h: number },
      sizing: "contain" | "cover" = "contain",
    ) => {
      const src = b.image?.src ?? "";
      const data = await imageData(src);
      if (data) {
        slide.addImage({
          data,
          x: zone.x,
          y: zone.y,
          w: zone.w,
          h: zone.h,
          sizing: { type: sizing, w: zone.w, h: zone.h },
        });
      } else {
        warnings.push(
          `Slide ${n}: image "${b.image?.alt || src}" could not be embedded — placeholder written.`,
        );
        addText(`[image: ${b.image?.alt || "missing"}]`, {
          x: zone.x,
          y: zone.y + zone.h / 2 - 0.25,
          w: zone.w,
          h: 0.5,
          fontSize: 16,
          italic: true,
          color: themeColors.muted,
          align: "center",
        });
      }
    };

    const titleZone = { x: 0.9, y: 0.65, w: 11.5, h: 1.1 };
    const addTitle = (align: PptxHAlign = "left") => {
      if (c.title) {
        addText(c.title.text, {
          ...titleZone,
          fontSize: Math.round(40 * c.scale),
          bold: true,
          align,
        });
      }
    };

    switch (c.layout) {
      case "blank":
        break;
      case "title": {
        addText(c.title?.text ?? s.title, {
          x: 1.2,
          y: 2.4,
          w: 10.9,
          h: 1.8,
          fontSize: 60,
          bold: true,
          align: "center",
        });
        stackBlocks(c.main, { x: 2.2, y: 4.3, w: 8.9, h: 1.6 }, 24, { align: "center" });
        break;
      }
      case "image-full": {
        if (c.image) {
          await addImageBlock(c.image, { x: 0, y: 0, w: 13.33, h: 7.5 }, "cover");
        }
        if (c.overlay.length) {
          slide.addShape("rect", {
            x: 0,
            y: 5.55,
            w: 13.33,
            h: 1.95,
            fill: { color: "171410", transparency: 32 },
            line: { type: "none" },
          });
          stackBlocks(c.overlay, { x: 0.9, y: 5.85, w: 11.5, h: 1.5 }, 22, { color: "F7F2E9" });
        }
        // Extra blocks beyond the overlay still travel, below it.
        if (c.main.length) {
          warnings.push(`Slide ${n}: text beyond the overlay was placed over the image.`);
          stackBlocks(c.main, { x: 0.9, y: 0.6, w: 11.5, h: 2 }, 20, { color: "F7F2E9" });
        }
        break;
      }
      case "split-left":
      case "split-right": {
        const imageZone =
          c.layout === "split-left"
            ? { x: 0.9, y: 0.75, w: 5.9, h: 5.6 }
            : { x: 6.55, y: 0.75, w: 5.9, h: 5.6 };
        const textZone =
          c.layout === "split-left"
            ? { x: 7.3, y: 0.9, w: 5.1, h: 5.7 }
            : { x: 0.9, y: 0.9, w: 5.1, h: 5.7 };
        if (c.image) await addImageBlock(c.image, imageZone);
        if (c.image?.image?.caption) {
          addText(c.image.image.caption, {
            x: imageZone.x,
            y: 6.45,
            w: imageZone.w,
            h: 0.4,
            fontSize: 13,
            italic: true,
            color: themeColors.muted,
            align: "center",
          });
        }
        const blocks = c.title && !c.main.includes(c.title) ? [c.title, ...c.main] : c.main;
        stackBlocks(blocks, textZone, 22);
        break;
      }
      case "two-column": {
        addTitle();
        stackBlocks(c.columns?.[0] ?? [], { x: 0.9, y: 1.9, w: 5.55, h: 4.9 }, 21);
        stackBlocks(c.columns?.[1] ?? [], { x: 6.9, y: 1.9, w: 5.55, h: 4.9 }, 21);
        break;
      }
      case "quote": {
        if (c.title) {
          addText(c.title.text, {
            x: 1.6,
            y: 1.1,
            w: 10.1,
            h: 0.6,
            fontSize: 18,
            color: themeColors.muted,
          });
        }
        slide.addShape("rect", {
          x: 1.6,
          y: 2.0,
          w: 0.06,
          h: 3.4,
          fill: { color: GOLD },
          line: { type: "none" },
        });
        stackBlocks(c.main, { x: 1.95, y: 2.0, w: 9.8, h: 4.2 }, 30);
        break;
      }
      case "code":
      case "table":
      case "chart": {
        addTitle();
        stackBlocks(
          c.main.filter((b) => b !== c.title),
          { x: 0.9, y: 1.85, w: 11.5, h: 5.1 },
          20,
        );
        break;
      }
      case "list": {
        addTitle();
        const listBlock = c.main.find((b) => b.kind === "list");
        const count = listBlock?.items?.length ?? 0;
        const base = count <= 3 ? 34 : count <= 7 ? 28 : 22;
        stackBlocks(
          c.main.filter((b) => b !== c.title),
          { x: 0.9, y: 1.9, w: 11.5, h: 5.0 },
          base,
        );
        break;
      }
      default: {
        // title-text and stack: title above, body below. Stack
        // keeps the old centred reading for mixed slides.
        if (c.layout === "stack") {
          const blocks = c.main;
          const first = blocks[0];
          if (first?.kind === "heading") {
            addText(first.text, {
              x: 1.2,
              y: 0.7,
              w: 10.9,
              h: 1.2,
              fontSize: Math.round(42 * c.scale),
              bold: true,
              align: "center",
            });
            stackBlocks(blocks.slice(1), { x: 1.6, y: 2.1, w: 10.1, h: 4.8 }, 22, {
              align: "center",
            });
          } else {
            stackBlocks(blocks, { x: 1.6, y: 1.0, w: 10.1, h: 5.9 }, 22, { align: "center" });
          }
          // Images inside a stack still travel.
          for (const b of blocks.filter((x) => x.kind === "image")) {
            await addImageBlock(b, { x: 3.7, y: 4.4, w: 6, h: 2.6 });
          }
        } else {
          addTitle();
          stackBlocks(
            c.main.filter((b) => b !== c.title),
            { x: 0.9, y: 1.9, w: 10.2, h: 5.0 },
            23,
          );
        }
      }
    }

    if (s.notes) slide.addNotes(s.notes);
  }

  await pptx.writeFile({ fileName: `${filename.replace(/\.md$/i, "") || "presentation"}.pptx` });
  return { warnings: [...new Set(warnings)] };
}

/** Write (or remove) the layout directive of one slide.
 *  Auto removes the directive so the text stays clean; the
 *  classifier treats a missing directive as automatic. */
export function setSlideLayout(
  source: string,
  slideIndex: number,
  layout: SlideLayoutName | "auto",
): string {
  const chunk = slideSourceChunks(source)[slideIndex];
  if (!chunk) return source;
  return replaceSlideChunk(source, slideIndex, setChunkLayout(chunk.raw, chunk.mode, layout));
}
