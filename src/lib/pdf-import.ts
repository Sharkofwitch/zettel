// Browser-side PDF → Markdown converter. Lazy-loads pdf.js from CDN. In
// addition to text it now extracts embedded images and persists them through
// the zettel image store, and detects math-like fragments so they survive as
// inline / block LaTeX.

import { storeImage } from "./image-store";

const VERSION = "4.7.76";
const BASE = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${VERSION}/build/`;

// pdf.js is lazy-loaded from a CDN rather than bundled, so the
// pdfjs-dist types are not available here; these are the minimal
// structural shapes of the module surface actually used below.
type PdfImageObject = {
  width?: number;
  height?: number;
  bitmap?: unknown;
  data?: Uint8ClampedArray | Uint8Array;
  kind?: number;
};
type PdfObjectStore = {
  has?: (name: string) => boolean;
  get: (name: string, callback: (data: PdfImageObject | null) => void) => void;
};
// Text items carry a string and a transform; marked-content items
// carry neither, and are skipped by the `str` check.
type PdfTextItem = { str: string; transform: number[]; height?: number } | { str?: undefined };
type PdfPage = {
  getOperatorList: () => Promise<{ fnArray: number[]; argsArray: unknown[] }>;
  getTextContent: () => Promise<{ items: PdfTextItem[] }>;
  objs: PdfObjectStore;
  commonObjs?: PdfObjectStore;
};
type PdfDocument = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPage>;
  getMetadata: () => Promise<{ info?: { Title?: string } } | null>;
};
type PdfJsModule = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (options: { data: ArrayBuffer }) => { promise: Promise<PdfDocument> };
};

let loaderPromise: Promise<PdfJsModule> | null = null;
function loadPdfJs(): Promise<PdfJsModule> {
  if (loaderPromise) return loaderPromise;
  loaderPromise = (async () => {
    const mod = (await import(/* @vite-ignore */ `${BASE}pdf.mjs`)) as unknown as PdfJsModule;
    mod.GlobalWorkerOptions.workerSrc = `${BASE}pdf.worker.mjs`;
    return mod;
  })();
  return loaderPromise;
}

const MATH_TOKENS = /(\\[A-Za-z]+|[∑∏∫√≤≥≠≈±×÷∞αβγδθλμπσφω]|\^\{|_\{)/;

// Promote math-like inline fragments into $…$ where it is fairly safe.
function reinjectMath(text: string): string {
  if (!MATH_TOKENS.test(text)) return text;
  // Whole-line equations starting/ending with brackets like [ … ]
  if (/^\s*\[\s*\\?[A-Za-z\\].+\]\s*$/.test(text)) {
    const inner = text.replace(/^\s*\[\s*/, "").replace(/\s*\]\s*$/, "");
    return `$$\n${inner}\n$$`;
  }
  // Wrap obvious LaTeX-token chunks. Conservative: only when the token list dominates.
  if (
    /\\(frac|sum|int|sqrt|alpha|beta|gamma|theta|infty|pi|cdot|leq|geq|neq|approx|in|forall|exists)/.test(
      text,
    )
  ) {
    return text.replace(
      /(\\[A-Za-z]+(?:\{[^{}]*\})*(?:\s*[\^_]\{[^{}]*\})?(?:\s*\\[A-Za-z]+(?:\{[^{}]*\})?)*)/g,
      (m) => `$${m}$`,
    );
  }
  return text;
}

async function extractPageImages(page: PdfPage): Promise<{ ref: string; w: number; h: number }[]> {
  const out: { ref: string; w: number; h: number }[] = [];
  try {
    const ops = await page.getOperatorList();
    const fns = ops.fnArray;
    const args = ops.argsArray;
    // Find paintImageXObject / paintJpegXObject calls (op codes vary by version).
    const objs = page.objs;
    const commonObjs = page.commonObjs;
    for (let i = 0; i < fns.length; i++) {
      const a = args[i];
      const name: unknown = Array.isArray(a) ? a[0] : null;
      if (typeof name !== "string" || !/^img_|^Im\d/.test(name)) continue;
      const img = await new Promise<PdfImageObject | null>((resolve) => {
        const get = (src: PdfObjectStore) => {
          try {
            src.get(name, (data) => resolve(data));
          } catch {
            resolve(null);
          }
        };
        if (objs.has?.(name)) get(objs);
        else if (commonObjs?.has?.(name)) get(commonObjs);
        else resolve(null);
      });
      if (!img) continue;
      const blob = await imageToPngBlob(img);
      if (!blob) continue;
      const stored = await storeImage(blob);
      out.push({ ref: stored.url, w: img.width ?? 0, h: img.height ?? 0 });
    }
  } catch {
    // Best-effort extraction: keep whatever images were gathered
    // before the failure and let the text conversion continue.
    return out;
  }
  return out;
}

async function imageToPngBlob(img: PdfImageObject): Promise<Blob | null> {
  try {
    const w = img.width;
    const h = img.height;
    if (!w || !h) return null;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const src = img.bitmap ?? img.data ?? null;
    if (src && typeof ImageBitmap !== "undefined" && src instanceof ImageBitmap) {
      ctx.drawImage(src, 0, 0);
    } else if (img.data) {
      // Raw pixel data. kind 1=grayscale 1bpp, 2=RGB 24bpp, 3=RGBA 32bpp.
      const data = img.data;
      const id = ctx.createImageData(w, h);
      const kind = img.kind;
      if (kind === 3 && data.length === w * h * 4) {
        id.data.set(data);
      } else if (kind === 2 || data.length === w * h * 3) {
        for (let i = 0, j = 0; i < data.length; i += 3, j += 4) {
          id.data[j] = data[i];
          id.data[j + 1] = data[i + 1];
          id.data[j + 2] = data[i + 2];
          id.data[j + 3] = 255;
        }
      } else if (kind === 1 || data.length === w * h) {
        for (let i = 0, j = 0; i < data.length; i++, j += 4) {
          id.data[j] = id.data[j + 1] = id.data[j + 2] = data[i];
          id.data[j + 3] = 255;
        }
      } else {
        return null;
      }
      ctx.putImageData(id, 0, 0);
    } else {
      return null;
    }
    return await new Promise<Blob | null>((res) => canvas.toBlob((b) => res(b), "image/png"));
  } catch {
    return null;
  }
}

export type PdfImportResult = { markdown: string; pages: number; images: number };

export async function pdfToMarkdown(file: File | ArrayBuffer): Promise<string> {
  const r = await pdfToMarkdownRich(file);
  return r.markdown;
}

export async function pdfToMarkdownRich(file: File | ArrayBuffer): Promise<PdfImportResult> {
  const pdfjs = await loadPdfJs();
  const data = file instanceof ArrayBuffer ? file : await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data }).promise;
  const out: string[] = [];
  let imageCount = 0;
  const meta = await doc.getMetadata().catch(() => null);
  const title = meta?.info?.Title?.trim();
  if (title) out.push(`# ${title}`, "");

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const items = tc.items;
    const lines = new Map<number, { x: number; str: string; h: number }[]>();
    for (const it of items) {
      if (!it.str) continue;
      const y = Math.round(it.transform[5]);
      const x = it.transform[4];
      const h = Math.abs(it.transform[3] || it.height || 10);
      if (!lines.has(y)) lines.set(y, []);
      lines.get(y)!.push({ x, str: it.str, h });
    }
    const ordered = Array.from(lines.entries()).sort((a, b) => b[0] - a[0]);
    const rendered: { text: string; h: number }[] = [];
    for (const [, parts] of ordered) {
      parts.sort((a, b) => a.x - b.x);
      const text = parts
        .map((p) => p.str)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (!text) continue;
      const h = Math.max(...parts.map((p) => p.h));
      rendered.push({ text, h });
    }

    // Pull embedded images for this page (best-effort).
    const imgs = await extractPageImages(page);
    imageCount += imgs.length;
    for (const im of imgs) {
      out.push("", `![figure (page ${p})](${im.ref})`, "");
    }

    if (!rendered.length) {
      if (p < doc.numPages) out.push("", "---", "");
      continue;
    }

    const heights = rendered.map((r) => Math.round(r.h));
    const freq = new Map<number, number>();
    heights.forEach((h) => freq.set(h, (freq.get(h) ?? 0) + 1));
    const base = [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0];

    let buf = "";
    const flush = () => {
      if (buf.trim()) {
        out.push(reinjectMath(buf.trim()));
        buf = "";
      }
    };
    for (const { text, h } of rendered) {
      const ratio = h / base;
      if (ratio >= 1.45) {
        flush();
        const level = ratio >= 1.9 ? 1 : ratio >= 1.6 ? 2 : 3;
        out.push("", `${"#".repeat(level)} ${text}`, "");
        continue;
      }
      if (/^[•·▪◦●○]\s+/.test(text) || /^[-*]\s+/.test(text)) {
        flush();
        out.push(text.replace(/^[•·▪◦●○]\s+/, "- "));
        continue;
      }
      if (/^\d+[.)]\s+/.test(text)) {
        flush();
        out.push(text);
        continue;
      }
      // Detect block math line wrapped in [ ... ]
      if (/^\s*\[.*\\(frac|sum|int|sqrt|infty).*\]\s*$/.test(text)) {
        flush();
        out.push("", reinjectMath(text), "");
        continue;
      }
      buf += (buf ? " " : "") + text;
      if (/[.!?]$/.test(text)) flush();
    }
    flush();
    if (p < doc.numPages) out.push("", "---", "");
  }
  return {
    markdown:
      out
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim() + "\n",
    pages: doc.numPages,
    images: imageCount,
  };
}
