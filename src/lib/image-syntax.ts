// Image syntax: standard markdown plus one readable attribute block.
//
//   ![Alt text](zettel://img/<hash> "Caption"){width=60% align=center}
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
  /** Character offsets of the whole construct in the source text. */
  start: number;
  end: number;
  /** 1-based source line. */
  line: number;
};

const WIDTH_PRESETS: Record<string, string> = {
  small: "33%",
  medium: "66%",
  large: "100%",
  full: "100%",
};

export function parseAttrs(raw: string | undefined): { width?: string; align?: ImageAlign } {
  const out: { width?: string; align?: ImageAlign } = {};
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
    }
  }
  return out;
}

/** CSS width for a width token, or undefined for the natural size. */
export function widthCss(width: string | undefined): string | undefined {
  if (!width) return undefined;
  return WIDTH_PRESETS[width] ?? width;
}

export function isFullWidth(width: string | undefined): boolean {
  return width === "full";
}

function escapeAlt(s: string): string {
  return s.replace(/[\[\]]/g, "").replace(/\s+/g, " ").trim();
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
}): string {
  const caption = img.caption?.trim() ? ` "${escapeCaption(img.caption)}"` : "";
  const attrs: string[] = [];
  if (img.width) attrs.push(`width=${img.width}`);
  if (img.align && img.align !== "center") attrs.push(`align=${img.align}`);
  else if (img.align === "center" && img.width) attrs.push("align=center");
  const block = attrs.length ? `{${attrs.join(" ")}}` : "";
  return `![${escapeAlt(img.alt)}](${img.src}${caption})${block}`;
}

// One image construct. The destination may be <…>-wrapped or bare
// (data URLs contain commas and semicolons but no spaces or parens
// once encoded; a bare destination stops at whitespace or ")").
const IMAGE_RE =
  /!\[([^\]]*)\]\(\s*(?:<([^>\s]+)>|([^\s)]+))(?:\s+"([^"]*)")?\s*\)(\{[^}\n]*\})?/g;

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
      IMAGE_RE.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = IMAGE_RE.exec(line))) {
        const attrs = parseAttrs(m[5]?.slice(1, -1));
        out.push({
          alt: m[1],
          src: m[2] ?? m[3] ?? "",
          caption: m[4] || undefined,
          width: attrs.width,
          align: attrs.align,
          start: offset + m.index,
          end: offset + m.index + m[0].length,
          line: i + 1,
        });
      }
    }
    offset += line.length + 1;
  });
  return out;
}

/** Parse a single line that is exactly one image (plus whitespace). */
export function parseImageLine(line: string): ImageRef | null {
  const trimmed = line.trim();
  IMAGE_RE.lastIndex = 0;
  const m = IMAGE_RE.exec(trimmed);
  if (!m || m.index !== 0 || m[0].length !== trimmed.length) return null;
  const attrs = parseAttrs(m[5]?.slice(1, -1));
  return {
    alt: m[1],
    src: m[2] ?? m[3] ?? "",
    caption: m[4] || undefined,
    width: attrs.width,
    align: attrs.align,
    start: 0,
    end: trimmed.length,
    line: 1,
  };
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
    if (!img.width && !img.align && !img.caption) continue;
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
