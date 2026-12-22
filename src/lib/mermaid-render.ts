import type { Mermaid as MermaidApi } from "mermaid";

let mermaidPromise: Promise<MermaidApi> | null = null;
function getMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid").then((m) => m.default);
  }
  return mermaidPromise;
}

/* Diagrams in the paper palette — never the default lavender.
   Re-initialised per render so a theme toggle re-colours them. */
function initMermaid(mermaid: MermaidApi, dark: boolean) {
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "base",
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
    themeVariables: dark
      ? {
          background: "transparent",
          primaryColor: "#2b241b",
          primaryTextColor: "#f0e8d8",
          primaryBorderColor: "#c9a45c",
          secondaryColor: "#262019",
          tertiaryColor: "#201b15",
          lineColor: "#d6b26e",
          textColor: "#f0e8d8",
          mainBkg: "#2b241b",
          nodeBorder: "#c9a45c",
          clusterBkg: "#201b15",
          clusterBorder: "rgba(201,164,92,0.4)",
          edgeLabelBackground: "#262019",
        }
      : {
          background: "transparent",
          primaryColor: "#efe7d8",
          primaryTextColor: "#2b2620",
          primaryBorderColor: "#b08d4f",
          secondaryColor: "#fffcf5",
          tertiaryColor: "#f7f2e9",
          lineColor: "#85652c",
          textColor: "#2b2620",
          mainBkg: "#efe7d8",
          nodeBorder: "#b08d4f",
          clusterBkg: "#fffcf5",
          clusterBorder: "rgba(176,141,79,0.45)",
          edgeLabelBackground: "#fffcf5",
        },
  });
}

let counter = 0;

/* Rendered diagrams are cached by theme + source, and renders are
   serialised through one queue. Mermaid measures into a temporary
   element in the document; concurrent render() calls (stage +
   overview thumbnails + the editor preview behind them) interfere
   with each other and can hand back an empty or collapsed SVG —
   which is exactly how the diagram vanished in Present while it
   rendered fine in Read. The cache also lets static markup (export
   preview, HTML/PDF export) include the finished SVG synchronously,
   because effects never run there. */
export const svgCache = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();
let queue: Promise<unknown> = Promise.resolve();

export function mermaidCacheKey(code: string, dark: boolean) {
  return `${dark ? "dark" : "light"}\n${code.trim()}`;
}

export function isDark() {
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark");
}

/* Mermaid's SVG carries width="100%" and an inline max-width, but no
   height — inside a scaled slide (transform: scale) or a thumbnail
   that collapses to zero height and only the plate label survives.
   Strip the inline cap; the component sizes the box from the viewBox
   aspect ratio instead, so the diagram has a real height everywhere. */
function normaliseSvg(svg: string) {
  return svg.replace(/\sstyle="[^"]*max-width:[^"]*"/, "");
}

export function renderMermaid(code: string, dark = isDark()): Promise<string> {
  const key = mermaidCacheKey(code, dark);
  const cached = svgCache.get(key);
  if (cached) return Promise.resolve(cached);
  const pending = inflight.get(key);
  if (pending) return pending;
  const task = queue.then(async () => {
    const mermaid = await getMermaid();
    initMermaid(mermaid, dark);
    const id = `mmd-${++counter}-${Date.now().toString(36)}`;
    const out = await mermaid.render(id, code.trim());
    const svg = normaliseSvg(out.svg);
    svgCache.set(key, svg);
    return svg;
  });
  queue = task.catch(() => undefined);
  const tracked = task.finally(() => {
    inflight.delete(key);
  });
  inflight.set(key, tracked);
  return tracked;
}

/* Warm the cache for every diagram in a document, so a following
   renderToStaticMarkup (export preview / HTML / PDF) contains the
   finished SVGs instead of empty plates. */
export async function prerenderMermaid(source: string): Promise<void> {
  const blocks = [...source.matchAll(/```(?:mermaid|mmd)\n([\s\S]*?)```/g)].map((m) => m[1]);
  await Promise.all(blocks.map((code) => renderMermaid(code).catch(() => "")));
}
