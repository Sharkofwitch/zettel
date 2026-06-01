import { useMemo, useState } from "react";
import { runPython } from "@/lib/pyodide-runner";
import { Mermaid } from "./Mermaid";

type Props = {
  inline?: boolean;
  className?: string;
  children?: React.ReactNode;
  runnable?: boolean;
  mermaidEnabled?: boolean;
};

function nodeToText(node: any): string {
  if (node == null) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeToText).join("");
  if (node.props?.children) return nodeToText(node.props.children);
  return "";
}

export function CodeBlock({ inline, className, children, runnable = true, mermaidEnabled = true }: Props) {
  const lang = ((className ?? "").match(/language-([\w+-]+)/)?.[1] ?? "").toLowerCase();
  const code = useMemo(() => nodeToText(children).replace(/\n$/, ""), [children]);
  const [out, setOut] = useState<{ stdout: string; result: string; error?: string } | null>(null);
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);

  if (inline) {
    return (
      <code className="rounded-md border border-border/60 bg-muted/70 px-1.5 py-[1px] font-mono text-[0.88em] text-foreground/90">
        {children}
      </code>
    );
  }

  if (mermaidEnabled && (lang === "mermaid" || lang === "mmd")) {
    return <Mermaid code={code} />;
  }

  const isPython = runnable && (lang === "python" || lang === "py");

  const run = async () => {
    setRunning(true);
    setOut({ stdout: "Loading Python runtime…", result: "" });
    const res = await runPython(code);
    setOut(res);
    setRunning(false);
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1200); } catch {}
  };

  return (
    <div className="not-prose my-5 overflow-hidden rounded-2xl border border-border/70 bg-[oklch(0.16_0.012_260)] text-[oklch(0.95_0.004_250)] shadow-soft">
      <div className="flex items-center justify-between border-b border-white/5 px-4 py-2 text-xs">
        <span className="font-mono tracking-wide text-white/60">{lang || "text"}</span>
        <div className="flex gap-2">
          <button onClick={copy} className="rounded-md px-2 py-1 text-white/70 transition hover:bg-white/10 hover:text-white">
            {copied ? "Copied" : "Copy"}
          </button>
          {isPython && (
            <button
              onClick={run}
              disabled={running}
              className="rounded-md bg-primary px-2.5 py-1 font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
            >
              {running ? "Running…" : "▸ Run"}
            </button>
          )}
        </div>
      </div>
      <pre className="overflow-x-auto px-4 py-3 text-sm leading-relaxed scroll-clean">
        <code className={className}>{children}</code>
      </pre>
      {out && (
        <div className="border-t border-white/5 bg-black/30 px-4 py-3 font-mono text-xs">
          {out.error ? (
            <pre className="whitespace-pre-wrap text-red-400">{out.error}</pre>
          ) : (
            <>
              {out.stdout && <pre className="whitespace-pre-wrap text-white/80">{out.stdout}</pre>}
              {out.result && <pre className="whitespace-pre-wrap text-emerald-300">⇒ {out.result}</pre>}
              {!out.stdout && !out.result && <span className="text-white/40">No output.</span>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
