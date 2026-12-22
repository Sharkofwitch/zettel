// Deterministic slide auto-layout.
//
// Layout is a pure function of the slide's source text: the same
// text classifies the same way on the stage, in the overview, in
// the slides HTML export and in the .pptx geometry. Only clearly
// recognisable shapes get a designed layout; anything mixed falls
// back to `stack`, which is exactly the centred flow the presenter
// has always shown — existing decks never get worse.
//
// Speaker notes (<!-- notes: … -->) and layout directives
// (<!-- layout: split-left -->) are extracted fence-safely before
// anything else: inside a code block they are code, not metadata.

import { parseImageLine, type ImageRef } from "./image-syntax";

export type SlideLayoutName =
  | "blank"
  | "title"
  | "title-text"
  | "split-left"
  | "split-right"
  | "image-full"
  | "two-column"
  | "quote"
  | "code"
  | "table"
  | "chart"
  | "list"
  | "stack";

export const LAYOUT_NAMES: SlideLayoutName[] = [
  "blank",
  "title",
  "title-text",
  "split-left",
  "split-right",
  "image-full",
  "two-column",
  "quote",
  "code",
  "table",
  "chart",
  "list",
  "stack",
];

export type SlideBlock = {
  kind:
    | "heading"
    | "paragraph"
    | "list"
    | "quote"
    | "code"
    | "diagram"
    | "math"
    | "table"
    | "chart"
    | "image"
    | "rule"
    | "column-break";
  /** Exact source slice, so zones render through the real pipeline. */
  source: string;
  /** Plain text, for geometry estimates and the .pptx export. */
  text: string;
  level?: number;
  items?: string[];
  ordered?: boolean;
  lang?: string;
  rows?: string[][];
  image?: ImageRef;
  chars: number;
};

export type ClassifiedSlide = {
  layout: SlideLayoutName;
  /** Source with notes and directives removed. */
  body: string;
  notes: string;
  directive?: SlideLayoutName | "auto";
  /** An unknown or impossible directive was ignored. */
  directiveIgnored?: string;
  blocks: SlideBlock[];
  title?: SlideBlock;
  /** Main zone blocks (everything the layout does not place apart). */
  main: SlideBlock[];
  image?: SlideBlock;
  columns?: [SlideBlock[], SlideBlock[]];
  overlay: SlideBlock[];
  /** Type scale step: 1 = full size … 0.64 = smallest readable. */
  scale: number;
  /** Too much for the stage at readable size: scroll, never shrink. */
  long: boolean;
  warnings: string[];
};

export function stripInline(s: string): string {
  return s
    .replace(/!\[([^\]]*)\]\([^)]*\)(\{[^}]*\})?/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (_m, t, label) => label || t)
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/~~(.+?)~~/g, "$1")
    .replace(/==(.+?)==/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\$\$?([^$]+)\$\$?/g, "$1")
    .trim();
}

/** Split a text into fenced / unfenced segments, keeping everything. */
function fenceSegments(text: string): { text: string; fence: boolean }[] {
  const lines = text.split("\n");
  const out: { text: string; fence: boolean }[] = [];
  let current: string[] = [];
  let inFence = false;
  const flush = (fence: boolean) => {
    if (current.length) out.push({ text: current.join("\n"), fence });
    current = [];
  };
  for (const line of lines) {
    const isFenceLine = /^\s*(```|~~~)/.test(line);
    if (isFenceLine && !inFence) {
      flush(false);
      inFence = true;
      current.push(line);
    } else if (isFenceLine && inFence) {
      current.push(line);
      flush(true);
      inFence = false;
    } else {
      current.push(line);
    }
  }
  flush(inFence);
  return out;
}

/** Extract notes and the layout directive, fence-safely. An
 *  unclosed comment stays visible text instead of swallowing the
 *  rest of the slide. */
export function extractSlideMeta(raw: string): {
  body: string;
  notes: string;
  directive?: SlideLayoutName | "auto";
  directiveIgnored?: string;
} {
  const notes: string[] = [];
  let directive: SlideLayoutName | "auto" | undefined;
  let directiveIgnored: string | undefined;
  const clean = fenceSegments(raw)
    .map((seg) => {
      if (seg.fence) return seg.text;
      // Inline code is code too: `<!-- layout: stack -->` in
      // backticks documents the directive, it does not set it.
      return seg.text
        .split(/(`[^`\n]*`)/g)
        .map((part, pi) =>
          pi % 2 === 1
            ? part
            : part.replace(/<!--([\s\S]*?)-->/g, (_whole, inner: string) => {
                const note = inner.match(/^\s*notes?:\s*([\s\S]*)$/i);
                if (note) {
                  if (note[1].trim()) notes.push(note[1].trim());
                  return "";
                }
                const dir = inner.match(/^\s*layout:\s*([a-z-]+)\s*$/i);
                if (dir) {
                  const value = dir[1].toLowerCase();
                  if (value === "auto") directive = "auto";
                  else if ((LAYOUT_NAMES as string[]).includes(value)) {
                    directive = value as SlideLayoutName;
                  } else {
                    directiveIgnored = value;
                  }
                  return "";
                }
                if (/^\s*column\s*$/i.test(inner)) return "\u0001column\u0001";
                // Any other comment is invisible metadata, as before.
                return "";
              }),
        )
        .join("");
    })
    .join("\n");
  return {
    body: clean.replace(/\n{3,}/g, "\n\n").trim(),
    notes: notes.join("\n\n"),
    directive,
    directiveIgnored,
  };
}

/** Backwards-compatible notes extraction, now fence-safe. */
export function extractNotes(body: string): { body: string; notes: string } {
  const meta = extractSlideMeta(body);
  return { body: meta.body, notes: meta.notes };
}

const DIAGRAM_LANGS = new Set(["mermaid", "diagram", "graphviz", "dot", "plantuml"]);

/** Zerlege a slide body (notes/directives already removed) into blocks. */
export function slideBlocks(body: string): SlideBlock[] {
  const blocks: SlideBlock[] = [];
  const lines = body.split("\n");
  let i = 0;
  const push = (b: Omit<SlideBlock, "chars">) =>
    blocks.push({ ...b, chars: b.text.replace(/\s/g, "").length });

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      i++;
      continue;
    }
    if (trimmed === "\u0001column\u0001") {
      push({ kind: "column-break", source: "", text: "" });
      i++;
      continue;
    }
    // Fenced code / diagram.
    const fence = trimmed.match(/^(```|~~~)\s*([\w+-]*)/);
    if (fence) {
      const start = i;
      i++;
      const code: string[] = [];
      while (i < lines.length && !/^\s*(```|~~~)\s*$/.test(lines[i])) {
        code.push(lines[i]);
        i++;
      }
      i++; // closing fence (or past the end)
      const lang = fence[2].toLowerCase();
      push({
        kind: DIAGRAM_LANGS.has(lang)
          ? "diagram"
          : lang === "chart" || lang === "csv"
            ? "chart"
            : "code",
        source: lines.slice(start, i).join("\n"),
        text: code.join("\n"),
        lang,
      });
      continue;
    }
    // Display math.
    if (trimmed.startsWith("$$")) {
      const start = i;
      const parts: string[] = [trimmed.replace(/^\$\$/, "")];
      if (!(trimmed.length > 2 && trimmed.endsWith("$$"))) {
        i++;
        while (i < lines.length && !lines[i].includes("$$")) {
          parts.push(lines[i]);
          i++;
        }
        if (i < lines.length) parts.push(lines[i].replace(/\$\$.*$/, ""));
      }
      i++;
      push({
        kind: "math",
        source: lines.slice(start, i).join("\n"),
        text: parts.join("\n").trim(),
      });
      continue;
    }
    // Heading (ATX; setext underlines were slide breaks already).
    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      push({
        kind: "heading",
        source: line,
        text: stripInline(heading[2]),
        level: heading[1].length,
      });
      i++;
      continue;
    }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      push({ kind: "rule", source: line, text: "" });
      i++;
      continue;
    }
    // Image alone on its line.
    const image = parseImageLine(trimmed);
    if (image) {
      push({ kind: "image", source: trimmed, text: image.alt, image });
      i++;
      continue;
    }
    // Table.
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? "")) {
      const start = i;
      const rows: string[][] = [];
      const cells = (l: string) =>
        l
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((c) => stripInline(c));
      rows.push(cells(line));
      i += 2;
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        rows.push(cells(lines[i]));
        i++;
      }
      push({
        kind: "table",
        source: lines.slice(start, i).join("\n"),
        text: rows.map((r) => r.join(" ")).join("\n"),
        rows,
      });
      continue;
    }
    // Quote.
    if (/^\s*>/.test(line)) {
      const start = i;
      const quote: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) {
        quote.push(lines[i].replace(/^\s*>\s?/, ""));
        i++;
      }
      push({
        kind: "quote",
        source: lines.slice(start, i).join("\n"),
        text: stripInline(quote.join(" ")),
      });
      continue;
    }
    // List (one level is enough for layout; nesting stays in source).
    if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
      const start = i;
      const items: string[] = [];
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      while (
        i < lines.length &&
        (/^\s*([-*+]|\d+[.)])\s+/.test(lines[i]) ||
          (/^\s{2,}\S/.test(lines[i]) && lines[i].trim() !== ""))
      ) {
        const item = lines[i].match(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.*)$/);
        if (item) items.push(stripInline(item[1]));
        else if (items.length) items[items.length - 1] += ` ${stripInline(lines[i].trim())}`;
        i++;
      }
      push({
        kind: "list",
        source: lines.slice(start, i).join("\n"),
        text: items.join("\n"),
        items,
        ordered,
      });
      continue;
    }
    // Paragraph: until a blank line or a block starter.
    const start = i;
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() !== "") {
      const l = lines[i].trim();
      if (
        i > start &&
        (/^(#{1,6})\s+/.test(l) ||
          /^\s*>/.test(lines[i]) ||
          /^\s*(```|~~~)/.test(lines[i]) ||
          parseImageLine(l) ||
          l === "\u0001column\u0001")
      )
        break;
      para.push(lines[i]);
      i++;
    }
    const source = para.join("\n");
    push({ kind: "paragraph", source, text: stripInline(source.replace(/\n/g, " ")) });
  }
  return blocks;
}

function estLines(blocks: SlideBlock[], charsPerLine: number): number {
  let lines = 0;
  for (const b of blocks) {
    if (b.kind === "heading") lines += b.level === 1 ? 2.4 : 1.8;
    else if (b.kind === "list") {
      for (const item of b.items ?? []) {
        lines += Math.max(1, Math.ceil(item.length / (charsPerLine - 4)));
      }
    } else if (b.kind === "code" || b.kind === "diagram") {
      lines += b.text.split("\n").length * 0.72;
    } else if (b.kind === "table") {
      lines += (b.rows?.length ?? 0) * 1.15;
    } else if (b.kind === "image") lines += 6;
    else if (b.kind === "math") lines += 2.2;
    else if (b.kind === "rule" || b.kind === "column-break") lines += 0.5;
    else lines += Math.max(1, Math.ceil(b.text.length / charsPerLine)) + 0.4;
  }
  return lines;
}

const SCALE_STEPS = [1, 0.88, 0.76, 0.64];

/** Pick the largest type step whose estimated lines fit the zone,
 *  or flag the slide long (scroll at readable size). */
function fitScale(linesAtFull: number, capacity: number): { scale: number; long: boolean } {
  for (const scale of SCALE_STEPS) {
    if (linesAtFull * scale <= capacity) return { scale, long: false };
  }
  return { scale: SCALE_STEPS[SCALE_STEPS.length - 1], long: true };
}

function dominant(blocks: SlideBlock[], kinds: SlideBlock["kind"][]): SlideBlock | null {
  const total = blocks.reduce((n, b) => n + b.chars, 0);
  if (!total) return null;
  const candidates = blocks.filter((b) => kinds.includes(b.kind));
  if (candidates.length !== 1) return null;
  const only = candidates[0];
  const rest = blocks.filter((b) => b !== only && b.kind !== "heading");
  if (rest.length === 0) return only;
  return only.chars / total >= 0.6 ? only : null;
}

function splitColumns(blocks: SlideBlock[]): [SlideBlock[], SlideBlock[]] | null {
  const marker = blocks.findIndex((b) => b.kind === "column-break");
  if (marker > 0 && marker < blocks.length - 1) {
    return [blocks.slice(0, marker), blocks.slice(marker + 1)];
  }
  // Two H3 groups.
  const h3 = blocks
    .map((b, idx) => (b.kind === "heading" && b.level === 3 ? idx : -1))
    .filter((idx) => idx >= 0);
  if (h3.length === 2 && h3[0] <= 1) {
    return [blocks.slice(h3[0], h3[1]), blocks.slice(h3[1])];
  }
  return null;
}

function balanceColumns(blocks: SlideBlock[]): [SlideBlock[], SlideBlock[]] {
  // Deterministic split at the block boundary that best balances
  // estimated height; a single long list splits at an item boundary.
  if (blocks.length === 1 && blocks[0].kind === "list" && (blocks[0].items?.length ?? 0) > 3) {
    const items = blocks[0].items ?? [];
    const half = Math.ceil(items.length / 2);
    const mk = (slice: string[]): SlideBlock => ({
      kind: "list",
      source: slice.map((t) => `- ${t}`).join("\n"),
      text: slice.join("\n"),
      items: slice,
      ordered: blocks[0].ordered,
      chars: slice.join("").length,
    });
    return [[mk(items.slice(0, half))], [mk(items.slice(half))]];
  }
  let best = 1;
  let bestDiff = Infinity;
  for (let cut = 1; cut < blocks.length; cut++) {
    const diff = Math.abs(estLines(blocks.slice(0, cut), 34) - estLines(blocks.slice(cut), 34));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = cut;
    }
  }
  return [blocks.slice(0, best), blocks.slice(best)];
}

function classifyAuto(blocks: SlideBlock[]): {
  layout: SlideLayoutName;
  title?: SlideBlock;
  main: SlideBlock[];
  image?: SlideBlock;
  columns?: [SlideBlock[], SlideBlock[]];
  overlay: SlideBlock[];
} {
  const visible = blocks.filter((b) => b.kind !== "column-break");
  const title = visible.find((b) => b.kind === "heading" && (b.level ?? 9) <= 3);
  const rest = visible.filter((b) => b !== title);
  const images = visible.filter((b) => b.kind === "image");
  const done = (
    layout: SlideLayoutName,
    main: SlideBlock[],
    extra: Partial<ReturnType<typeof classifyAuto>> = {},
  ) => ({ layout, title, main, overlay: [], ...extra });

  if (visible.length === 0) return done("blank", []);

  // image-full: one image, at most a heading and/or a short line.
  if (images.length === 1) {
    const others = visible.filter((b) => b !== images[0]);
    const shortEnough = others.every(
      (b) => b.kind === "heading" || (b.kind === "paragraph" && b.text.length <= 80),
    );
    if (shortEnough && others.length <= 2) {
      return done("image-full", [], { image: images[0], overlay: others });
    }
  }

  // Dominant single block: quote / code / table.
  const quote = dominant(visible, ["quote"]);
  if (quote) {
    const source = rest.filter((b) => b !== quote);
    if (source.every((b) => b.kind === "paragraph" && b.text.length <= 90)) {
      return done("quote", [quote, ...source]);
    }
  }
  const code = dominant(visible, ["code", "diagram", "math", "chart"]);
  if (code && rest.every((b) => b === code || (b.kind === "paragraph" && b.text.length <= 120))) {
    return done(code.kind === "chart" ? "chart" : "code", rest);
  }
  const table = dominant(visible, ["table"]);
  if (table && rest.every((b) => b === table || (b.kind === "paragraph" && b.text.length <= 120))) {
    return done("table", rest);
  }

  // Split: exactly one image plus a modest amount of text. The
  // source order decides the side — image first means image left.
  if (images.length === 1) {
    const textBlocks = visible.filter((b) => b !== images[0]);
    const chars = textBlocks.reduce((n, b) => n + b.text.length, 0);
    const kindsOk = textBlocks.every((b) =>
      ["heading", "paragraph", "list", "quote"].includes(b.kind),
    );
    if (kindsOk && chars <= 700 && estLines(textBlocks, 34) <= 11) {
      const imageFirst = visible.indexOf(images[0]) < visible.findIndex((b) => b !== images[0]);
      return done(imageFirst ? "split-left" : "split-right", textBlocks, { image: images[0] });
    }
    return done("stack", visible);
  }
  if (images.length > 1) return done("stack", visible);

  // Two columns via marker or two H3 groups.
  const cols = splitColumns(blocks.filter((b) => b !== title));
  if (cols) return done("two-column", [], { columns: cols });

  // Title slide: H1 plus at most a subtitle.
  if (title && title.level === 1) {
    const sub = rest;
    if (
      sub.length === 0 ||
      (sub.length === 1 &&
        ((sub[0].kind === "paragraph" && sub[0].text.length <= 140) ||
          (sub[0].kind === "heading" && sub[0].level === 2)))
    ) {
      return done("title", sub);
    }
  }

  const list = dominant(visible, ["list"]);
  if (list && rest.every((b) => b === list || (b.kind === "paragraph" && b.text.length <= 120))) {
    return done("list", rest);
  }

  if (
    title &&
    rest.length > 0 &&
    rest.every((b) => ["paragraph", "list", "quote", "heading"].includes(b.kind)) &&
    rest.filter((b) => b.kind === "list").length <= 1
  ) {
    return done("title-text", rest);
  }

  return done("stack", visible);
}

export function layoutPossible(layout: SlideLayoutName, blocks: SlideBlock[]): boolean {
  const images = blocks.filter((b) => b.kind === "image").length;
  switch (layout) {
    case "split-left":
    case "split-right":
    case "image-full":
      return images >= 1;
    case "quote":
      return blocks.some((b) => b.kind === "quote");
    case "code":
      return blocks.some((b) => ["code", "diagram", "math"].includes(b.kind));
    case "table":
      return blocks.some((b) => b.kind === "table");
    case "chart":
      return blocks.some((b) => b.kind === "chart" || b.kind === "table");
    case "list":
      return blocks.some((b) => b.kind === "list");
    case "two-column":
      return blocks.filter((b) => b.kind !== "column-break").length >= 2;
    default:
      return true;
  }
}

function forcedLayout(
  layout: SlideLayoutName,
  blocks: SlideBlock[],
): ReturnType<typeof classifyAuto> {
  const visible = blocks.filter((b) => b.kind !== "column-break");
  const title = visible.find((b) => b.kind === "heading" && (b.level ?? 9) <= 3);
  const rest = visible.filter((b) => b !== title);
  const image = visible.find((b) => b.kind === "image");
  switch (layout) {
    case "blank":
      return { layout, title: undefined, main: [], overlay: [] };
    case "image-full": {
      const overlay = visible.filter((b) => b !== image).slice(0, 2);
      const extra = visible.filter((b) => b !== image).slice(2);
      return { layout, title, main: extra, image, overlay };
    }
    case "split-left":
    case "split-right":
      return { layout, title, main: visible.filter((b) => b !== image), image, overlay: [] };
    case "two-column": {
      const cols =
        splitColumns(blocks.filter((b) => b !== title)) ??
        balanceColumns(rest.length ? rest : visible);
      return { layout, title, main: [], columns: cols, overlay: [] };
    }
    case "title":
      return { layout, title, main: rest, overlay: [] };
    case "stack":
      return { layout, title, main: visible, overlay: [] };
    default:
      return { layout, title, main: rest.length ? rest : visible, overlay: [] };
  }
}

function finishClassification(
  meta: ReturnType<typeof extractSlideMeta>,
  blocks: SlideBlock[],
  result: ReturnType<typeof classifyAuto>,
  warnings: string[],
): ClassifiedSlide {
  // Type scale + long-slide detection per layout zone.
  let scale = 1;
  let long = false;
  const fit = (lines: number, capacity: number) => {
    const f = fitScale(lines, capacity);
    scale = f.scale;
    long = f.long;
  };
  switch (result.layout) {
    case "split-left":
    case "split-right":
      fit(estLines(result.main, 34), 13.5);
      break;
    case "two-column": {
      const [a, b] = result.columns ?? [[], []];
      fit(Math.max(estLines(a, 34), estLines(b, 34)), 12.5);
      break;
    }
    case "quote":
      fit(estLines(result.main, 42), 10);
      break;
    case "chart":
      fit(estLines(result.main, 60), 14);
      break;
    case "code": {
      const codeBlock = result.main.find((b) =>
        ["code", "diagram", "math", "chart"].includes(b.kind),
      );
      const codeLines = codeBlock ? codeBlock.text.split("\n").length : 0;
      fit(
        codeLines * 0.72 +
          estLines(
            result.main.filter((b) => b !== codeBlock),
            60,
          ),
        15,
      );
      break;
    }
    case "table": {
      const t = result.main.find((b) => b.kind === "table");
      const rows = t?.rows?.length ?? 0;
      const cols = t?.rows?.[0]?.length ?? 0;
      fit(rows * 1.15, 13);
      if (cols > 8 || rows > 12) {
        long = true;
        warnings.push("Wide or tall table — it scrolls at readable size on the stage.");
      }
      break;
    }
    case "list": {
      const listBlock = result.main.find((b) => b.kind === "list");
      const items = listBlock?.items?.length ?? 0;
      fit(estLines(result.main, 52), 12.5);
      if (items > 12) long = true;
      break;
    }
    case "title":
    case "blank":
    case "image-full":
      break;
    default:
      fit(estLines(result.main, 58), 13);
  }
  if (long && result.layout !== "stack") {
    warnings.push("Long slide — scrolls at reading size; split it with --- for the stage.");
  }

  return {
    layout: result.layout,
    body: meta.body,
    notes: meta.notes,
    directive: meta.directive,
    directiveIgnored: meta.directiveIgnored,
    blocks,
    title: result.title,
    main: result.main,
    image: result.image,
    columns: result.columns,
    overlay: result.overlay,
    scale,
    long,
    warnings,
  };
}

/** Classify one slide's raw source (notes/directives included). */
export function classifySlide(raw: string, autoLayout = true): ClassifiedSlide {
  const meta = extractSlideMeta(raw);
  const blocks = slideBlocks(meta.body);
  const warnings: string[] = [];
  if (meta.directiveIgnored) {
    warnings.push(
      `Unknown layout "${meta.directiveIgnored}" — automatic layout used. Valid: ${LAYOUT_NAMES.join(", ")}, auto.`,
    );
  }
  let result: ReturnType<typeof classifyAuto>;
  if (!autoLayout) {
    const visible = blocks.filter((b) => b.kind !== "column-break");
    result = {
      layout: "stack",
      title: visible.find((b) => b.kind === "heading"),
      main: visible,
      overlay: [],
    };
  } else if (meta.directive && meta.directive !== "auto") {
    if (layoutPossible(meta.directive, blocks)) {
      result = forcedLayout(meta.directive, blocks);
    } else {
      warnings.push(
        `Layout "${meta.directive}" does not fit this slide's content — automatic layout used.`,
      );
      result = classifyAuto(blocks);
    }
  } else {
    result = classifyAuto(blocks);
  }
  return finishClassification(meta, blocks, result, warnings);
}

export type LayoutCandidate = {
  layout: SlideLayoutName;
  possible: boolean;
  reason: string;
  warnings: string[];
  estimatedLines: number;
  classified: ClassifiedSlide;
};

/** Every layout judged against this slide's actual blocks. The
 *  workbench shows possible candidates as miniatures and keeps
 *  the rest under "All layouts" with the reason they do not fit,
 *  instead of offering names that would silently fall back. */
export function layoutCandidates(raw: string): LayoutCandidate[] {
  const meta = extractSlideMeta(raw);
  const blocks = slideBlocks(meta.body);
  const visible = blocks.filter((b) => b.kind !== "column-break");
  const title = visible.find((b) => b.kind === "heading" && (b.level ?? 9) <= 3);
  const rest = visible.filter((b) => b !== title);
  const images = visible.filter((b) => b.kind === "image");
  const has = (kinds: SlideBlock["kind"][]) => visible.some((b) => kinds.includes(b.kind));
  const textChars = visible
    .filter((b) => b.kind !== "image")
    .reduce((n, b) => n + b.text.length, 0);

  const judge = (layout: SlideLayoutName): { possible: boolean; reason: string } => {
    switch (layout) {
      case "blank":
        return visible.length === 0
          ? { possible: true, reason: "The slide is empty — a deliberate pause." }
          : { possible: false, reason: "The slide has content; blank would hide it." };
      case "title":
        if (!title) return { possible: false, reason: "Needs a heading to carry the slide." };
        return rest.length <= 2 && textChars <= 220
          ? { possible: true, reason: "A heading with at most a short subtitle." }
          : { possible: false, reason: "Too much body text for a title slide." };
      case "title-text":
        if (!title) return { possible: false, reason: "Needs a heading above the text." };
        return rest.length > 0
          ? { possible: true, reason: "Heading above, body below." }
          : { possible: false, reason: "No body text under the heading yet." };
      case "split-left":
      case "split-right":
        if (images.length === 0)
          return { possible: false, reason: "Needs one image beside the text." };
        if (images.length > 1)
          return { possible: false, reason: "More than one image — split shows exactly one." };
        return rest.length > 0 || title
          ? {
              possible: true,
              reason:
                layout === "split-left" ? "Image left, text right." : "Text left, image right.",
            }
          : { possible: false, reason: "Needs text beside the image." };
      case "image-full":
        if (images.length === 0)
          return { possible: false, reason: "Needs one image to fill the slide." };
        if (images.length > 1)
          return { possible: false, reason: "More than one image — full-bleed shows exactly one." };
        return visible.length <= 3
          ? { possible: true, reason: "One image edge to edge, short overlay text." }
          : { possible: false, reason: "Too much text to overlay on one image." };
      case "two-column": {
        const listItems = visible.find((b) => b.kind === "list")?.items?.length ?? 0;
        return visible.length >= 2 || listItems >= 4
          ? { possible: true, reason: "Content divides into two balanced columns." }
          : { possible: false, reason: "Needs at least two blocks or a longer list." };
      }
      case "quote":
        return has(["quote"])
          ? { possible: true, reason: "The quote carries the slide." }
          : { possible: false, reason: "Needs a quote block (> …)." };
      case "code":
        return has(["code", "diagram", "math"])
          ? { possible: true, reason: "Code, diagram or maths gets the wide zone." }
          : { possible: false, reason: "Needs a code, diagram or maths block." };
      case "table":
        return has(["table"])
          ? { possible: true, reason: "The table gets the wide zone." }
          : { possible: false, reason: "Needs a table." };
      case "chart":
        return has(["chart", "table"])
          ? { possible: true, reason: "Rows become bars." }
          : { possible: false, reason: "Needs chart rows or a table." };
      case "list":
        return has(["list"])
          ? { possible: true, reason: "The list is the slide." }
          : { possible: false, reason: "Needs a list." };
      case "stack":
        return visible.length > 0
          ? { possible: true, reason: "Centred flow — always fits, never surprises." }
          : { possible: false, reason: "The slide is empty; blank says that honestly." };
    }
  };

  return LAYOUT_NAMES.map((layout) => {
    const judged = judge(layout);
    const classified = finishClassification(meta, blocks, forcedLayout(layout, blocks), []);
    const warnings = [...classified.warnings];
    if (classified.long && !warnings.some((w) => /long/i.test(w))) {
      warnings.push("Too long for 16:9 at readable size — split it with ---.");
    }
    // "Fitting" means fitting: a layout the content overflows at
    // readable size is not offered as fitting, however well its
    // shape matches. It stays listed with the reason, so the
    // picker never contradicts the too-long warning.
    const possible = judged.possible && !classified.long;
    const reason =
      judged.possible && classified.long
        ? "Shape fits, but the content is too long for 16:9 at readable size — split the slide first."
        : judged.reason;
    return {
      layout,
      possible,
      reason,
      warnings,
      estimatedLines: Math.round(estLines(classified.main, 52) * 10) / 10,
      classified,
    };
  });
}

/** Set or replace the layout directive at the top of a slide chunk. */
export function withLayoutDirective(chunk: string, layout: SlideLayoutName | "auto"): string {
  const without = chunk.replace(/^[ \t]*<!--\s*layout:\s*[a-z-]+\s*-->[ \t]*\n?/gim, "");
  if (layout === "auto") return without;
  return `<!-- layout: ${layout} -->\n${without.replace(/^\n+/, "")}`;
}

/** Body safe to render: column markers are layout metadata. */
export function displayBody(body: string): string {
  return body
    .split("\n")
    .filter((l) => l.trim() !== "\u0001column\u0001")
    .join("\n")
    .split("\u0001column\u0001")
    .join("");
}
