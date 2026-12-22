// Image syntax: standard markdown plus one readable attribute block.
//
//   ![Alt text](zettel://img/<hash> "Caption"){width=60% align=center ratio=1600x900}
//
// ratio carries the natural dimensions measured at insert time, so
// the layout reserves the exact box before a single byte loads —
// no layout shift, no flicker, on any device, even for linked
// images whose metadata lives on a foreign server. Insert paths
// write ratio=WIDTHxHEIGHT (1600x900); hand-written ratio=3/1,
// ratio=3:1 and ratio=2.35/1 mean the same and are normalised to
// the x form whenever the line is rewritten.
//
// The alt text describes the image for screen readers and text
// exports. The title slot carries the visible caption. Width and
// alignment live in the text itself, so copying the text copies the
// layout — there is no hidden per-image database. Unknown or broken
// attributes are ignored, never an error.

export type ImageAlign = "left" | "center" | "right";

export type ImageRef = {
  alt: string;
  src: string;
  caption?: string;
  /** "60%", "480px", or a preset: small | medium | large | full. */
  width?: string;
  align?: ImageAlign;
  /** Natural dimensions "1600x900", measured at insert time. */
  ratio?: string;
  /** Character offsets of the whole construct in the source text. */
  start: number;
  end: number;
  /** 1-based source line. */
  line: number;
};

/** Canonical ratio token, or undefined. Accepts the written form
 *  1600x900 and the hand-typed 3/1, 3:1, 2.35/1 — all become
 *  "WxH". A ratio outside 1:20…20:1 is a typo, not a photograph,
 *  and is ignored rather than reserving an absurd box. */
export function normalizeRatio(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const m = raw.trim().match(/^(\d+(?:\.\d+)?)[x×/:](\d+(?:\.\d+)?)$/i);
  if (!m) return undefined;
  const w = Number(m[1]);
  const h = Number(m[2]);
  if (!(w > 0) || !(h > 0)) return undefined;
  const r = w / h;
  if (r < 1 / 20 || r > 20) return undefined;
  const fmt = (n: number) => String(Math.round(n * 1000) / 1000);
  return `${fmt(w)}x${fmt(h)}`;
}

const WIDTH_PRESETS: Record<string, string> = {
  small: "33%",
  medium: "66%",
  large: "100%",
  full: "100%",
};

export function parseAttrs(raw: string | undefined): {
  width?: string;
  align?: ImageAlign;
  ratio?: string;
} {
  const out: { width?: string; align?: ImageAlign; ratio?: string } = {};
  if (!raw) return out;
  for (const part of raw.trim().split(/\s+/)) {
    const m = part.match(/^([a-z]+)=(.+)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "width") {
      if (/^(small|medium|large|full)$/i.test(value)) out.width = value.toLowerCase();
      else if (/^\d{1,3}%$/.test(value)) {
        const n = Math.min(100, Math.max(10, Number(value.slice(0, -1))));
        out.width = `${n}%`;
      } else if (/^\d{2,4}px$/i.test(value)) {
        const n = Math.min(1600, Math.max(80, Number(value.slice(0, -2))));
        out.width = `${n}px`;
      }
    } else if (key === "align" && /^(left|center|right)$/i.test(value)) {
      out.align = value.toLowerCase() as ImageAlign;
    } else if (key === "ratio") {
      const ratio = normalizeRatio(value);
      if (ratio) out.ratio = ratio;
    }
  }
  return out;
}

/** CSS width for a width token, or undefined for the natural size. */
export function widthCss(width: string | undefined): string | undefined {
  if (!width) return undefined;
  return WIDTH_PRESETS[width] ?? width;
}

/** CSS aspect-ratio for a ratio token ("1600x900" -> "1600 / 900"). */
export function ratioCss(ratio: string | undefined): string | undefined {
  const canonical = normalizeRatio(ratio);
  if (!canonical) return undefined;
  const [w, h] = canonical.split("x");
  return `${w} / ${h}`;
}

export function isFullWidth(width: string | undefined): boolean {
  return width === "full";
}

function escapeAlt(s: string): string {
  return s.replace(/[[\]]/g, "").replace(/\s+/g, " ").trim();
}

function escapeCaption(s: string): string {
  return s.replace(/"/g, "'").replace(/\s+/g, " ").trim();
}

/** The canonical one-line form the UI writes. */
export function serializeImage(img: {
  alt: string;
  src: string;
  caption?: string;
  width?: string;
  align?: ImageAlign;
  /** Natural dimensions "1600x900", measured at insert time. */
  ratio?: string;
}): string {
  const caption = img.caption?.trim() ? ` "${escapeCaption(img.caption)}"` : "";
  const attrs: string[] = [];
  if (img.width) attrs.push(`width=${img.width}`);
  if (img.align && img.align !== "center") attrs.push(`align=${img.align}`);
  else if (img.align === "center" && img.width) attrs.push("align=center");
  const ratio = normalizeRatio(img.ratio);
  if (ratio) attrs.push(`ratio=${ratio}`);
  const block = attrs.length ? `{${attrs.join(" ")}}` : "";
  return `![${escapeAlt(img.alt)}](${img.src}${caption})${block}`;
}

// One image construct. The destination may be <…>-wrapped or bare.
// Bare destinations may contain balanced parentheses — data URLs
// with url(…) inside an SVG and ordinary URLs like
// …/File_(1).jpg both do — so the scan balances parens instead of
// stopping at the first ")", which used to make such an image
// invisible to layout classification while it still rendered.
function scanImageAt(text: string, start: number): ImageRef | null {
  if (!text.startsWith("![", start)) return null;
  const altEnd = text.indexOf("](", start + 2);
  if (altEnd < 0) return null;
  const alt = text.slice(start + 2, altEnd);
  if (alt.includes("[") || alt.includes("\n")) return null;
  let i = altEnd + 2;
  while (text[i] === " " || text[i] === "\t") i++;
  let src = "";
  if (text[i] === "<") {
    const close = text.indexOf(">", i + 1);
    if (close < 0) return null;
    src = text.slice(i + 1, close);
    i = close + 1;
  } else {
    const from = i;
    let depth = 0;
    while (i < text.length) {
      const ch = text[i];
      if (ch === "(") depth++;
      else if (ch === ")") {
        if (depth === 0) break;
        depth--;
      } else if ((ch === " " || ch === "\t" || ch === "\n") && depth === 0) break;
      i++;
    }
    src = text.slice(from, i);
    if (!src) return null;
  }
  while (text[i] === " " || text[i] === "\t") i++;
  let caption: string | undefined;
  if (text[i] === '"' || text[i] === "'") {
    const quote = text[i];
    const close = text.indexOf(quote, i + 1);
    if (close < 0) return null;
    caption = text.slice(i + 1, close) || undefined;
    i = close + 1;
    while (text[i] === " " || text[i] === "\t") i++;
  }
  if (text[i] !== ")") return null;
  i++;
  let width: string | undefined;
  let align: ImageAlign | undefined;
  let ratio: string | undefined;
  if (text[i] === "{") {
    const close = text.indexOf("}", i + 1);
    if (close > i && !text.slice(i, close).includes("\n")) {
      const attrs = parseAttrs(text.slice(i + 1, close));
      width = attrs.width;
      align = attrs.align;
      ratio = attrs.ratio;
      i = close + 1;
    }
  }
  return { alt, src, caption, width, align, ratio, start, end: i, line: 1 };
}

/** Every image in a text, with offsets. Images inside fenced code
 *  blocks are code, not images, and are skipped. */
export function findImages(text: string): ImageRef[] {
  const out: ImageRef[] = [];
  const lines = text.split("\n");
  let offset = 0;
  let inFence = false;
  lines.forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    if (!inFence) {
      let at = line.indexOf("![");
      while (at >= 0) {
        const img = scanImageAt(line, at);
        if (img) {
          out.push({ ...img, start: offset + img.start, end: offset + img.end, line: i + 1 });
          at = line.indexOf("![", img.end);
        } else {
          at = line.indexOf("![", at + 2);
        }
      }
    }
    offset += line.length + 1;
  });
  return out;
}

/** Parse a single line that is exactly one image (plus whitespace). */
export function parseImageLine(line: string): ImageRef | null {
  const trimmed = line.trim();
  const img = scanImageAt(trimmed, 0);
  if (!img || img.end !== trimmed.length) return null;
  return img;
}

const GENERIC_ALT =
  /^(img|image|photo|picture|screenshot|screen shot|dsc|pxl|untitled|download|paste|clipboard)[\s._-]*\d*$/i;

/** A human alt suggestion from a file name. Camera and screenshot
 *  names describe nothing, so they suggest an empty alt instead of
 *  making a screen reader read "IMG 2041". */
export function altFromFilename(name: string): string {
  const stem = name
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!stem || GENERIC_ALT.test(stem)) return "";
  if (/^\d[\d\s.]*$/.test(stem)) return "";
  return stem;
}

export function isGenericAlt(alt: string): boolean {
  return !alt.trim() || GENERIC_ALT.test(alt.trim());
}

/** For other markdown tools: drop the attribute block (it would show
 *  as literal text there) and put the caption under the image as an
 *  italic line. Everything else is untouched. */
export function imagesForOtherTools(text: string): string {
  const images = findImages(text);
  let out = text;
  // Replace back to front so offsets stay valid.
  for (const img of [...images].reverse()) {
    if (!img.width && !img.align && !img.caption && !img.ratio) continue;
    const plain = `![${escapeAlt(img.alt)}](${img.src})`;
    const withCaption = img.caption ? `${plain}\n\n*${img.caption.trim()}*` : plain;
    out = out.slice(0, img.start) + withCaption + out.slice(img.end);
  }
  return out;
}

/** Remove speaker-note / directive comments for plain-text style
 *  exports, fence-safely: a comment inside a code block is code. */
export function stripCommentsFenceSafe(text: string): string {
  const parts = text.split(/(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$))/g);
  return parts
    .map((part, i) => (i % 2 === 1 ? part : part.replace(/<!--[\s\S]*?-->/g, "")))
    .join("");
}
