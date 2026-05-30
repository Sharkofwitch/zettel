import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { MarkdownPreview } from "@/components/MarkdownPreview";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "zet.tel — a clean page for markdown" },
      { name: "description", content: "Zettel. One page. Write markdown with LaTeX and runnable Python — nothing in your way." },
    ],
  }),
  component: Index,
});

const SAMPLE = `# Zettel

*Zettel* — German for *a single page*. One surface for writing, math and code.

Drop a \`.md\` file anywhere on this page to open it. Press **⌘P** to toggle preview, **⌘S** to save.

## Math

$$
\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}
$$

## Python — runs in your browser

\`\`\`python
import math
print("π ≈", math.pi)
\`\`\`

> Less interface. More page.
`;

type Mode = "write" | "read" | "split";

function Index() {
  const [text, setText] = useState(SAMPLE);
  const [filename, setFilename] = useState("zettel.md");
  const [mode, setMode] = useState<Mode>("split");
  const [dragOver, setDragOver] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("zet.tel:doc");
      const name = localStorage.getItem("zet.tel:name");
      const m = localStorage.getItem("zet.tel:mode") as Mode | null;
      if (saved) setText(saved);
      if (name) setFilename(name);
      if (m) setMode(m);
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("zet.tel:doc", text);
      localStorage.setItem("zet.tel:name", filename);
      localStorage.setItem("zet.tel:mode", mode);
    } catch {}
  }, [text, filename, mode]);

  const stats = useMemo(() => {
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    const minutes = Math.max(1, Math.round(words / 220));
    return { words, minutes };
  }, [text]);

  const openFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      setText(String(reader.result ?? ""));
      setFilename(file.name);
    };
    reader.readAsText(file);
  };

  const download = () => {
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename.endsWith(".md") ? filename : `${filename || "zettel"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Keyboard: ⌘S save · ⌘P toggle preview · ⌘B bold · ⌘I italic
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === "s") { e.preventDefault(); download(); }
      else if (k === "p") { e.preventDefault(); setMode((m) => (m === "write" ? "split" : m === "split" ? "read" : "write")); }
      else if (k === "b") { e.preventDefault(); wrap("**"); }
      else if (k === "i") { e.preventDefault(); wrap("*"); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const wrap = (before: string, after = before) => {
    const ta = editorRef.current;
    if (!ta) return;
    const s = ta.selectionStart, e = ta.selectionEnd;
    const sel = text.slice(s, e);
    setText(text.slice(0, s) + before + sel + after + text.slice(e));
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(s + before.length, e + before.length);
    });
  };

  // Tab indents inside the editor
  const onKey: React.KeyboardEventHandler<HTMLTextAreaElement> = (e) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = e.currentTarget;
      const s = ta.selectionStart;
      setText(text.slice(0, s) + "  " + text.slice(s));
      requestAnimationFrame(() => ta.setSelectionRange(s + 2, s + 2));
    }
  };

  return (
    <main
      className="min-h-screen"
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files?.[0]; if (f) openFile(f); }}
    >
      {/* Single, quiet top bar */}
      <header className="fixed inset-x-0 top-0 z-30">
        <div className="mx-auto flex h-12 w-[min(1100px,calc(100%-1.5rem))] items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-foreground text-background">
              <span className="font-serif text-[13px] leading-none">z</span>
            </div>
            <input
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              spellCheck={false}
              className="min-w-0 max-w-[40vw] truncate bg-transparent text-[13px] text-foreground/80 outline-none placeholder:text-muted-foreground"
            />
          </div>

          <div className="flex items-center gap-1">
            <div className="hidden items-center gap-0.5 rounded-full bg-muted/60 p-0.5 text-[11px] sm:flex">
              {(["write", "split", "read"] as Mode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`rounded-full px-2.5 py-1 capitalize transition ${
                    mode === m ? "bg-background text-foreground shadow-soft" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="relative">
              <button
                onClick={() => setMenuOpen((o) => !o)}
                onBlur={() => setTimeout(() => setMenuOpen(false), 120)}
                className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Menu"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/></svg>
              </button>
              {menuOpen && (
                <div className="glass-strong absolute right-0 mt-1.5 w-52 overflow-hidden rounded-xl p-1 text-[13px] shadow-pop">
                  <MenuItem onClick={() => fileInputRef.current?.click()} hint="">Open .md…</MenuItem>
                  <MenuItem onClick={download} hint="⌘S">Export .md</MenuItem>
                  <Sep />
                  <MenuItem onClick={() => { setText(""); setFilename("untitled.md"); }} hint="">New page</MenuItem>
                  <MenuItem onClick={() => setText(SAMPLE)} hint="">Insert sample</MenuItem>
                </div>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.markdown,.txt,text/markdown,text/plain"
              hidden
              onChange={(e) => { const f = e.target.files?.[0]; if (f) openFile(f); e.currentTarget.value = ""; }}
            />
          </div>
        </div>
      </header>

      {/* The page */}
      <section className="mx-auto w-[min(1100px,calc(100%-1.5rem))] pt-16 pb-14">
        <div className={`grid gap-4 ${mode === "split" ? "lg:grid-cols-2" : "grid-cols-1"}`}>
          {(mode === "write" || mode === "split") && (
            <textarea
              ref={editorRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKey}
              spellCheck={false}
              placeholder="Begin your zettel…"
              className="scroll-clean h-[calc(100vh-7rem)] w-full resize-none bg-transparent font-mono text-[14px] leading-[1.7] text-foreground/90 outline-none placeholder:text-muted-foreground/60"
            />
          )}
          {(mode === "read" || mode === "split") && (
            <div className="scroll-clean h-[calc(100vh-7rem)] overflow-y-auto pr-1">
              <MarkdownPreview source={text} />
            </div>
          )}
        </div>
      </section>

      {/* Footer — barely there */}
      <footer className="fixed inset-x-0 bottom-0 z-20 pointer-events-none">
        <div className="mx-auto flex h-8 w-[min(1100px,calc(100%-1.5rem))] items-center justify-between text-[11px] text-muted-foreground">
          <span>{stats.words} words · {stats.minutes} min read</span>
          <span className="hidden sm:inline">⌘P preview · ⌘S save · drop .md to open</span>
        </div>
      </footer>

      {dragOver && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-background/50 backdrop-blur-sm">
          <div className="glass-strong rounded-2xl border border-dashed border-foreground/30 px-8 py-6 text-center">
            <div className="text-base font-medium tracking-tight">Drop your page</div>
            <div className="mt-0.5 text-xs text-muted-foreground">.md · .markdown · .txt</div>
          </div>
        </div>
      )}
    </main>
  );
}

function MenuItem({ children, onClick, hint }: { children: React.ReactNode; onClick: () => void; hint?: string }) {
  return (
    <button
      onMouseDown={(e) => { e.preventDefault(); onClick(); }}
      className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-foreground/90 hover:bg-accent"
    >
      <span>{children}</span>
      {hint && <span className="text-[10px] text-muted-foreground">{hint}</span>}
    </button>
  );
}
function Sep() { return <div className="my-1 h-px bg-border" />; }
