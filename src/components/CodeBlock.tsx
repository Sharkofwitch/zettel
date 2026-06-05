import { useEffect, useMemo, useState } from "react";
import { runPython } from "@/lib/pyodide-runner";
import { Mermaid } from "./Mermaid";

type Props = {
  className?: string;
  children?: React.ReactNode;
  runnable?: boolean;
  mermaidEnabled?: boolean;
  highlight?: boolean;
};

function nodeToText(node: any): string {
  if (node == null) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeToText).join("");
  if (node.props?.children) return nodeToText(node.props.children);
  return "";
}

// Lazy-loaded singleton highlight.js instance.
let hljsPromise: Promise<any> | null = null;
function getHljs() {
  if (!hljsPromise) hljsPromise = import("highlight.js").then((m) => m.default ?? m);
  return hljsPromise;
}

// Map of friendly aliases -> hljs language names where they differ.
const LANG_ALIAS: Record<string, string> = {
  js: "javascript", jsx: "javascript",
  ts: "typescript", tsx: "typescript",
  sh: "bash", shell: "bash", zsh: "bash",
  py: "python",
  yml: "yaml",
  md: "markdown",
};

export function CodeBlock({ className, children, runnable = true, mermaidEnabled = true, highlight = true }: Props) {
  const lang = ((className ?? "").match(/language-([\w+-]+)/)?.[1] ?? "").toLowerCase();
  const code = useMemo(() => nodeToText(children).replace(/\n$/, ""), [children]);
  const [out, setOut] = useState<{ stdout: string; result: string; error?: string } | null>(null);
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [highlighted, setHighlighted] = useState<string | null>(null);

  // Re-highlight whenever code/lang changes.
  useEffect(() => {
    let cancelled = false;
    if (!highlight || !code) { setHighlighted(highlight ? "" : null); return; }
    (async () => {
      try {
        const hljs = await getHljs();
        const target = LANG_ALIAS[lang] ?? lang;
        let html = "";
        if (target && hljs.getLanguage(target)) {
          html = hljs.highlight(code, { language: target, ignoreIllegals: true }).value;
        } else {
          html = hljs.highlightAuto(code).value;
        }
        if (!cancelled) setHighlighted(html);
      } catch {
        if (!cancelled) setHighlighted(null);
      }
    })();
    return () => { cancelled = true; };
  }, [code, lang]);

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

  // Color-coded chip per language family.
  const langChip = lang
    ? `inline-flex items-center gap-1 rounded-md px-1.5 py-[1.5px] font-mono text-[10.5px] tracking-wide ${langChipColor(lang)}`
    : "font-mono text-[10.5px] text-white/55";

  return (
    <div className="not-prose group/code my-5 overflow-hidden rounded-2xl border border-white/[0.06] bg-[oklch(0.17_0.018_265)] text-[oklch(0.95_0.004_250)] shadow-soft ring-1 ring-black/5">
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] bg-white/[0.02] px-3.5 py-2 text-xs">
        <span className={langChip}>
          <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
          {lang || "text"}
        </span>
        <div className="flex items-center gap-1 opacity-70 transition group-hover/code:opacity-100">
          <button
            onClick={copy}
            className="rounded-md px-2 py-1 text-white/75 transition hover:bg-white/10 hover:text-white"
          >
            {copied ? "Copied ✓" : "Copy"}
          </button>
          {isPython && (
            <button
              onClick={run}
              disabled={running}
              className="rounded-md bg-emerald-500/90 px-2.5 py-1 font-medium text-black transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {running ? "Running…" : "▸ Run"}
            </button>
          )}
        </div>
      </div>
      <pre className="overflow-x-auto px-4 py-3.5 text-[13px] leading-[1.65] scroll-clean">
        {highlighted !== null ? (
          <code
            className={`hljs ${className ?? ""}`}
            dangerouslySetInnerHTML={{ __html: highlighted || escapeHtml(code) }}
          />
        ) : (
          <code className={className}>{code}</code>
        )}
      </pre>
      {out && (
        <div className="border-t border-white/[0.06] bg-black/30 px-4 py-3 font-mono text-xs">
          {out.error ? (
            <pre className="whitespace-pre-wrap text-red-400">{out.error}</pre>
          ) : (
            <>
              {out.stdout && <pre className="whitespace-pre-wrap text-white/85">{out.stdout}</pre>}
              {out.result && <pre className="whitespace-pre-wrap text-emerald-300">⇒ {out.result}</pre>}
              {!out.stdout && !out.result && <span className="text-white/40">No output.</span>}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function langChipColor(lang: string) {
  const map: Record<string, string> = {
    python: "text-emerald-300 bg-emerald-400/10",
    py: "text-emerald-300 bg-emerald-400/10",
    js: "text-amber-300 bg-amber-400/10",
    javascript: "text-amber-300 bg-amber-400/10",
    ts: "text-sky-300 bg-sky-400/10",
    typescript: "text-sky-300 bg-sky-400/10",
    tsx: "text-sky-300 bg-sky-400/10",
    jsx: "text-amber-300 bg-amber-400/10",
    rust: "text-orange-300 bg-orange-400/10",
    go: "text-cyan-300 bg-cyan-400/10",
    bash: "text-zinc-300 bg-white/5",
    sh: "text-zinc-300 bg-white/5",
    html: "text-rose-300 bg-rose-400/10",
    css: "text-indigo-300 bg-indigo-400/10",
    json: "text-yellow-200 bg-yellow-400/10",
    sql: "text-pink-300 bg-pink-400/10",
    mermaid: "text-fuchsia-300 bg-fuchsia-400/10",
  };
  return map[lang] ?? "text-white/75 bg-white/5";
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
