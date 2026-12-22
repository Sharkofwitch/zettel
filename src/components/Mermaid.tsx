import { memo, useEffect, useState } from "react";
import {
  isDark,
  mermaidCacheKey,
  renderMermaid,
  svgCache,
} from "@/lib/mermaid-render";

function viewBoxOf(svg: string): { w: number; h: number } | null {
  const m = svg.match(/viewBox="([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+)"/);
  if (!m) return null;
  const w = parseFloat(m[3]);
  const h = parseFloat(m[4]);
  return w > 0 && h > 0 ? { w, h } : null;
}

export const Mermaid = memo(function Mermaid({ code }: { code: string }) {
  const [err, setErr] = useState<string | null>(null);
  // Synchronous cache hit: Present, thumbnails and static export
  // markup show the diagram on first paint, no async gap.
  const [svg, setSvg] = useState<string>(() => svgCache.get(mermaidCacheKey(code, isDark())) ?? "");

  const [dark, setDark] = useState(isDark());
  useEffect(() => {
    const mo = new MutationObserver(() => setDark(isDark()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);
  useEffect(() => {
    let cancelled = false;
    const cached = svgCache.get(mermaidCacheKey(code, dark));
    if (cached) {
      setSvg(cached);
      setErr(null);
      return;
    }
    renderMermaid(code, dark)
      .then((out) => {
        if (!cancelled) {
          setSvg(out);
          setErr(null);
        }
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const message =
          typeof e === "object" && e !== null && "message" in e && e.message != null
            ? String(e.message)
            : String(e);
        setErr(message);
      });
    return () => {
      cancelled = true;
    };
  }, [code, dark]);

  if (err) {
    return (
      <div className="not-prose my-5 overflow-hidden rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
        <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-destructive/80">
          Mermaid error
        </div>
        <pre className="overflow-x-auto whitespace-pre-wrap text-[12px] text-destructive">
          {err}
        </pre>
        <pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-[11px] text-muted-foreground">
          {code}
        </pre>
      </div>
    );
  }
  const vb = svg ? viewBoxOf(svg) : null;
  return (
    <div className="not-prose my-4 overflow-hidden rounded-2xl border border-border bg-[var(--code-bg)] px-4 py-3">
      <div className="mb-2 flex items-center justify-between text-[11px] uppercase tracking-wider text-muted-foreground">
        <span>diagram</span>
      </div>
      {/* Explicit box from the viewBox: width capped at the natural
          size, height from the aspect ratio, never collapsed. While
          the first render is in flight the plate reserves its space
          instead of shrinking to the label. */}
      <div
        className="mx-auto w-full [&_svg]:block [&_svg]:h-full [&_svg]:w-full"
        style={
          vb
            ? {
                maxWidth: Math.min(vb.w, 26 * 16 * (vb.w / vb.h)),
                aspectRatio: `${vb.w} / ${vb.h}`,
              }
            : { minHeight: 180 }
        }
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </div>
  );
});
