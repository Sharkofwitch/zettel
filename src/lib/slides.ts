// Slides from one text, and the single PowerPoint export.
// A line of three dashes starts a new slide — but never inside a
// fenced code block, and never as a setext heading underline.
// Speaker notes live in <!-- notes: ... --> comments: they are shown
// to the presenter and written into the .pptx notes field, never
// onto the slide itself.

import { resolveToDataUrl } from "./image-store";

export type Slide = { title: string; body: string; notes: string };

export function extractNotes(body: string): { body: string; notes: string } {
  const notes: string[] = [];
  const clean = body.replace(/<!--\s*notes?:\s*([\s\S]*?)-->/gi, (_m, n) => {
    notes.push(String(n).trim());
    return "";
  });
  return { body: clean.trim(), notes: notes.filter(Boolean).join("\n\n") };
}

export function splitSlides(source: string): Slide[] {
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

  let bodies = chunks.map((c) => c.join("\n").trim()).filter(Boolean);
  if (!sawBreak && bodies.length === 1) {
    // No explicit breaks: fall back to one slide per H1/H2, but only
    // when there are several — a single heading is one slide.
    const byHeading = bodies[0]
      .split(/\n(?=#{1,2}\s+)/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (byHeading.length > 1) bodies = byHeading;
  }
  if (!bodies.length) bodies = [source.trim() || "# Untitled"];

  return bodies.map((raw, i) => {
    const { body, notes } = extractNotes(raw);
    const title =
      body.match(/^#{1,3}\s+(.+)$/m)?.[1]?.replace(/[*_`]/g, "").trim() || `Slide ${i + 1}`;
    return { title, body, notes };
  });
}

function stripInline(s: string): string {
  return s
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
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

type Block =
  | { kind: "text"; lines: string[] }
  | { kind: "table"; rows: string[][] }
  | { kind: "image"; alt: string; src: string };

function slideBlocks(body: string, title: string): Block[] {
  const blocks: Block[] = [];
  let text: string[] = [];
  const flush = () => {
    if (text.some((l) => l.trim())) blocks.push({ kind: "text", lines: text });
    text = [];
  };
  const lines = body.split("\n");
  let inFence = false;
  let titleSkipped = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      text.push(line);
      continue;
    }
    if (!titleSkipped && /^#{1,3}\s+/.test(line) && stripInline(line.replace(/^#{1,3}\s+/, "")) === title) {
      titleSkipped = true;
      continue;
    }
    const img = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (img) {
      flush();
      blocks.push({ kind: "image", alt: img[1], src: img[2] });
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? "")) {
      flush();
      const rows: string[][] = [];
      const cells = (l: string) =>
        l.trim().replace(/^\||\|$/g, "").split("|").map((c) => stripInline(c));
      rows.push(cells(line));
      i += 2;
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        rows.push(cells(lines[i]));
        i++;
      }
      i--;
      blocks.push({ kind: "table", rows });
      continue;
    }
    const clean = stripInline(
      line
        .replace(/^#{1,6}\s+/, "")
        .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/, "☐ ")
        .replace(/^\s*[-*+]\s+/, "• ")
        .replace(/^\s*>\s?/, ""),
    );
    text.push(clean);
  }
  flush();
  return blocks;
}

/** The one PowerPoint export, used by the editor and the presenter. */
export async function exportPptx(source: string, filename: string): Promise<void> {
  const mod = await import("pptxgenjs");
  const PptxGenJS = (mod as any).default ?? mod;
  const pptx = new PptxGenJS();
  pptx.title = filename.replace(/\.md$/i, "");
  pptx.author = "zet-tel";
  pptx.layout = "LAYOUT_WIDE"; // 13.33 × 7.5 in

  for (const s of splitSlides(source)) {
    const slide = pptx.addSlide();
    slide.background = { color: "F7F2E9" };
    slide.addText(s.title, {
      x: 0.6, y: 0.4, w: 12.1, h: 1.0,
      fontSize: 36, bold: true, fontFace: "Georgia", color: "2B2620",
    });
    let y = 1.6;
    for (const block of slideBlocks(s.body, s.title)) {
      if (y > 6.9) break;
      if (block.kind === "image") {
        const data = block.src.startsWith("zettel://")
          ? await resolveToDataUrl(block.src).catch(() => null)
          : block.src.startsWith("data:")
            ? block.src
            : null;
        if (data) {
          slide.addImage({ data, x: 0.6, y, w: 6, h: Math.min(3.4, 7 - y), sizing: { type: "contain", w: 6, h: Math.min(3.4, 7 - y) } });
          y += Math.min(3.4, 7 - y) + 0.2;
        } else if (block.alt) {
          slide.addText(`[image: ${block.alt}]`, { x: 0.6, y, w: 12.1, h: 0.4, fontSize: 14, italic: true, fontFace: "Georgia", color: "7A6F5F" });
          y += 0.5;
        }
      } else if (block.kind === "table") {
        const rows = block.rows.map((r, ri) =>
          r.map((c) => ({
            text: c,
            options: { bold: ri === 0, fontFace: "Georgia", fontSize: 14, color: "2B2620" },
          })),
        );
        const h = Math.min(0.42 * rows.length, 7 - y);
        slide.addTable(rows, { x: 0.6, y, w: 12.1, h, border: { type: "solid", color: "D8CBB2", pt: 0.75 } });
        y += h + 0.25;
      } else {
        const body = block.lines.join("\n").trim();
        if (!body) continue;
        // Shrink type as content grows so text stays on the slide.
        const chars = body.length;
        const fontSize = chars > 1400 ? 13 : chars > 900 ? 15 : chars > 550 ? 17 : 20;
        const estLines = body.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 95)), 0);
        const h = Math.min(estLines * (fontSize / 60) + 0.3, 7 - y);
        slide.addText(body, {
          x: 0.6, y, w: 12.1, h,
          fontSize, fontFace: "Georgia", color: "2B2620",
          valign: "top", paraSpaceAfter: 6,
        });
        y += h + 0.15;
      }
    }
    if (s.notes) slide.addNotes(s.notes);
  }

  await pptx.writeFile({ fileName: `${filename.replace(/\.md$/i, "") || "presentation"}.pptx` });
}
