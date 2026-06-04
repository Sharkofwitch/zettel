// Browser-side PDF → Markdown converter. Lazy-loads pdf.js from CDN so we
// don't bloat the bundle. Best-effort: extracts text per page with simple
// heuristics for headings, lists and paragraph breaks.

const VERSION = "4.7.76";
const BASE = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${VERSION}/build/`;

let loaderPromise: Promise<any> | null = null;
function loadPdfJs(): Promise<any> {
  if (loaderPromise) return loaderPromise;
  loaderPromise = (async () => {
    const mod: any = await import(/* @vite-ignore */ `${BASE}pdf.mjs`);
    mod.GlobalWorkerOptions.workerSrc = `${BASE}pdf.worker.mjs`;
    return mod;
  })();
  return loaderPromise;
}

export async function pdfToMarkdown(file: File | ArrayBuffer): Promise<string> {
  const pdfjs = await loadPdfJs();
  const data = file instanceof ArrayBuffer ? file : await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data }).promise;
  const out: string[] = [];
  const meta = await doc.getMetadata().catch(() => null);
  const title = (meta?.info?.Title as string | undefined)?.trim();
  if (title) out.push(`# ${title}`, "");

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    // Group items into lines by their y coordinate.
    const items = tc.items as any[];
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
      const text = parts.map((p) => p.str).join(" ").replace(/\s+/g, " ").trim();
      if (!text) continue;
      const h = Math.max(...parts.map((p) => p.h));
      rendered.push({ text, h });
    }
    if (!rendered.length) continue;

    // Determine a body baseline (most common height).
    const heights = rendered.map((r) => Math.round(r.h));
    const freq = new Map<number, number>();
    heights.forEach((h) => freq.set(h, (freq.get(h) ?? 0) + 1));
    const base = [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0];

    // Merge consecutive body lines into paragraphs; promote larger lines to headings.
    let buf = "";
    const flush = () => { if (buf.trim()) { out.push(buf.trim()); buf = ""; } };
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
      buf += (buf ? " " : "") + text;
      if (/[.!?]$/.test(text)) flush();
    }
    flush();
    if (p < doc.numPages) out.push("", "---", "");
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}
