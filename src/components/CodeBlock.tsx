import { memo, useEffect, useMemo, useState } from "react";
import { runPython } from "@/lib/pyodide-runner";
import { Mermaid } from "./Mermaid";
import { ChartBlock } from "./Chart";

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
let hljsSync: any = null;
function getHljs() {
  if (!hljsPromise) {
    hljsPromise = import("highlight.js").then((m) => {
      hljsSync = m.default ?? m;
      return hljsSync;
    });
  }
  return hljsPromise;
}

// Map of friendly aliases -> hljs language names where they differ.
const LANG_ALIAS: Record<string, string> = {
  js: "javascript",
  jsx: "javascript",
  ts: "typescript",
  tsx: "typescript",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  py: "python",
  yml: "yaml",
  md: "markdown",
};

const highlightCache = new Map<string, string>();
const cacheKey = (lang: string, code: string) => `${lang}\n${code}`;

/** Warm the highlight cache so static export markup (no effects)
 *  contains coloured code, like the diagram prerender. */
export async function prerenderHighlight(source: string): Promise<void> {
  const blocks = [...source.matchAll(/```([\w+-]*)\n([\s\S]*?)```/g)];
  if (!blocks.length) return;
  const hljs = await getHljs().catch(() => null);
  if (!hljs) return;
  for (const [, rawLang, rawCode] of blocks) {
    const lang = rawLang.toLowerCase();
    const code = rawCode.replace(/\n$/, "");
    const target = LANG_ALIAS[lang] ?? lang;
    if (target && hljs.getLanguage(target)) {
      try {
        highlightCache.set(
          cacheKey(lang, code),
          hljs.highlight(code, { language: target, ignoreIllegals: true }).value,
        );
      } catch {}
    }
  }
}

export const CodeBlock = memo(function CodeBlock({
  className,
  children,
  runnable = true,
  mermaidEnabled = true,
  highlight = true,
}: Props) {
  const lang = ((className ?? "").match(/language-([\w+-]+)/)?.[1] ?? "").toLowerCase();
  const code = useMemo(() => nodeToText(children).replace(/\n$/, ""), [children]);
  const [out, setOut] = useState<{ stdout: string; result: string; error?: string } | null>(null);
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  // Highlight synchronously once the library is loaded: an async
  // round-trip per keystroke painted plain code first and colour
  // a frame later — visible flicker while typing near a block.
  const [hljsReady, setHljsReady] = useState(Boolean(hljsSync));
  useEffect(() => {
    if (!highlight || hljsSync) return;
    let cancelled = false;
    getHljs()
      .then(() => {
        if (!cancelled) setHljsReady(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [highlight]);
  const highlighted = useMemo<string | null>(() => {
    if (!highlight || !code) return highlight ? "" : null;
    const cached = highlightCache.get(cacheKey(lang, code));
    if (cached !== undefined) return cached;
    if (!hljsSync) return null;
    const target = LANG_ALIAS[lang] ?? lang;
    let html = "";
    try {
      if (target && hljsSync.getLanguage(target)) {
        html = hljsSync.highlight(code, { language: target, ignoreIllegals: true }).value;
      }
    } catch {
      html = "";
    }
    // Unknown or missing language stays plain: guessing a
    // language coloured ordinary prose as code.
    highlightCache.set(cacheKey(lang, code), html);
    return html;
    // hljsReady flips once when the library lands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, lang, highlight, hljsReady]);

  if (mermaidEnabled && (lang === "mermaid" || lang === "mmd")) {
    return <Mermaid code={code} />;
  }
  if (lang === "chart" || lang === "csv") {
    return <ChartBlock code={code} />;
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
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {}
  };

  // One quiet chip in the paper palette, whatever the language.
  const langChip =
    "inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-[1.5px] font-mono text-[11px] tracking-wide text-muted-foreground";

  return (
    <div className="not-prose group/code my-5 overflow-hidden rounded-2xl border border-border bg-[var(--code-bg)] text-[var(--code-ink)] shadow-soft">
      <div className="flex items-center justify-between gap-2 border-b border-border/70 px-3.5 py-2 text-xs">
        <span className={langChip}>
          <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
          {lang || "text"}
        </span>
        <div className="flex items-center gap-1 opacity-70 zet-trans group-hover/code:opacity-100">
          <button
            onClick={copy}
            className="rounded-md px-2 py-1 text-muted-foreground zet-trans hover:bg-muted hover:text-foreground"
          >
            {copied ? "Copied ✓" : "Copy"}
          </button>
          {isPython && (
            <button
              onClick={run}
              disabled={running}
              className="rounded-md bg-primary px-2.5 py-1 font-medium text-primary-foreground zet-trans hover:opacity-90 disabled:opacity-50"
            >
              {running ? "Running…" : "▸ Run"}
            </button>
          )}
        </div>
      </div>
      {/* Wrap at spaces first; break-word only splits a token that
          cannot fit on its own line (anywhere broke mid-token). */}
      <pre className="overflow-x-hidden whitespace-pre-wrap break-words px-4 py-3.5 text-[13px] leading-[1.65]">
        {highlighted !== null ? (
          <code
            className={`hljs block whitespace-pre-wrap break-words ${className ?? ""}`}
            dangerouslySetInnerHTML={{ __html: highlighted || escapeHtml(code) }}
          />
        ) : (
          <code className={`block whitespace-pre-wrap break-words ${className ?? ""}`}>{code}</code>
        )}
      </pre>
      {out && (
        <div className="border-t border-border/70 px-4 py-3 font-mono text-xs">
          {out.error ? (
            <pre className="whitespace-pre-wrap text-destructive">{out.error}</pre>
          ) : (
            <>
              {out.stdout && (
                <pre className="whitespace-pre-wrap text-foreground/90">{out.stdout}</pre>
              )}
              {out.result && <pre className="whitespace-pre-wrap text-primary">⇒ {out.result}</pre>}
              {!out.stdout && !out.result && (
                <span className="text-muted-foreground">No output.</span>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
});

function escapeHtml(s: string) {
  return s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string,
  );
}
