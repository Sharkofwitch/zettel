import { useEffect, useRef, useState } from "react";

let mermaidPromise: Promise<any> | null = null;
function getMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid").then((m) => {
      const mermaid = m.default;
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "loose",
        theme: document.documentElement.classList.contains("dark") ? "dark" : "default",
        fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
      });
      return mermaid;
    });
  }
  return mermaidPromise;
}

let counter = 0;

export function Mermaid({ code }: { code: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const [svg, setSvg] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const mermaid = await getMermaid();
        const id = `mmd-${++counter}-${Date.now().toString(36)}`;
        const out = await mermaid.render(id, code.trim());
        if (!cancelled) {
          setSvg(out.svg);
          setErr(null);
        }
      } catch (e: any) {
        if (!cancelled) setErr(e?.message ?? String(e));
      }
    })();
    return () => { cancelled = true; };
  }, [code]);

  if (err) {
    return (
      <div className="not-prose my-5 overflow-hidden rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
        <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-destructive/80">Mermaid error</div>
        <pre className="overflow-x-auto whitespace-pre-wrap text-[12px] text-destructive">{err}</pre>
        <pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-[11px] text-muted-foreground">{code}</pre>
      </div>
    );
  }
  return (
    <div className="not-prose my-5 overflow-hidden rounded-2xl border border-border/70 bg-background/50 p-4">
      <div className="mb-2 flex items-center justify-between text-[11px] uppercase tracking-wider text-muted-foreground">
        <span>diagram · mermaid</span>
      </div>
      <div
        ref={ref}
        className="flex justify-center [&_svg]:!max-w-full [&_svg]:h-auto"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </div>
  );
}
