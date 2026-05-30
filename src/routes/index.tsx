import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { MarkdownPreview } from "@/components/MarkdownPreview";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "zet.tel — markdown, beautifully" },
      { name: "description", content: "Upload, edit and preview markdown with LaTeX and live Python execution in your browser." },
      { property: "og:title", content: "zet.tel — markdown, beautifully" },
      { property: "og:description", content: "Upload, edit and preview markdown with LaTeX and live Python execution." },
    ],
  }),
  component: Index,
});

const SAMPLE = `# Welcome to **zet.tel**

A calm, modern editor for your markdown — with LaTeX and runnable Python, right in your browser.

## Write naturally

> "Simplicity is the ultimate sophistication." — *Leonardo da Vinci*

- Drag a \`.md\` file onto the editor to open it
- Use the **toolbar** for quick formatting
- Export back to markdown anytime

## Math, rendered

Inline: $e^{i\\pi} + 1 = 0$

Block:

$$
\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}
$$

## Run Python live

\`\`\`python
import math

def estimate_pi(n):
    inside = 0
    for i in range(n):
        x = (i * 7919) % 1000 / 1000
        y = (i * 6113) % 1000 / 1000
        if x*x + y*y <= 1:
            inside += 1
    return 4 * inside / n

print("π ≈", estimate_pi(5000))
print("math.pi =", math.pi)
\`\`\`

| Feature | Status |
| --- | --- |
| Markdown | ✅ |
| LaTeX | ✅ |
| Python | ✅ |
`;

type Tab = "split" | "edit" | "preview";

function Index() {
  const [text, setText] = useState(SAMPLE);
  const [filename, setFilename] = useState("welcome.md");
  const [tab, setTab] = useState<Tab>("split");
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);

  // Restore from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem("zet.tel:doc");
      const name = localStorage.getItem("zet.tel:name");
      if (saved) setText(saved);
      if (name) setFilename(name);
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("zet.tel:doc", text);
      localStorage.setItem("zet.tel:name", filename);
    } catch {}
  }, [text, filename]);

  const stats = useMemo(() => {
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    const chars = text.length;
    const lines = text.split("\n").length;
    return { words, chars, lines };
  }, [text]);

  const openFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      setText(String(reader.result ?? ""));
      setFilename(file.name);
    };
    reader.readAsText(file);
  };

  const onDrop: React.DragEventHandler = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) openFile(file);
  };

  const download = () => {
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename.endsWith(".md") ? filename : `${filename || "document"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const insertAround = (before: string, after = before) => {
    const ta = editorRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const sel = text.slice(start, end);
    const next = text.slice(0, start) + before + sel + after + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(start + before.length, end + before.length);
    });
  };

  const insertLine = (prefix: string) => {
    const ta = editorRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const lineStart = text.lastIndexOf("\n", start - 1) + 1;
    const next = text.slice(0, lineStart) + prefix + text.slice(lineStart);
    setText(next);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(start + prefix.length, start + prefix.length);
    });
  };

  return (
    <main
      className="min-h-screen"
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
    >
      {/* Header */}
      <header className="sticky top-0 z-30">
        <div className="glass-strong mx-auto mt-3 flex w-[min(1400px,calc(100%-1.5rem))] items-center justify-between gap-3 rounded-2xl px-3 py-2.5 sm:px-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-[oklch(0.7_0.18_290)] text-primary-foreground shadow-soft">
              <span className="font-serif text-lg font-semibold">z</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-semibold tracking-tight">zet.tel</span>
                <span className="hidden text-xs text-muted-foreground sm:inline">markdown, beautifully</span>
              </div>
              <input
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                className="w-full max-w-[260px] truncate bg-transparent text-xs text-muted-foreground outline-none focus:text-foreground"
              />
            </div>
          </div>

          <div className="hidden items-center gap-1 rounded-full border border-border bg-surface/70 p-1 text-xs md:flex">
            {(["edit", "split", "preview"] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-full px-3 py-1.5 capitalize transition ${
                  tab === t ? "bg-foreground text-background shadow-soft" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.markdown,.txt,text/markdown,text/plain"
              hidden
              onChange={(e) => { const f = e.target.files?.[0]; if (f) openFile(f); e.currentTarget.value = ""; }}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-accent"
            >
              Upload
            </button>
            <button
              onClick={download}
              className="rounded-full bg-foreground px-3 py-1.5 text-xs font-medium text-background transition hover:opacity-90"
            >
              Export .md
            </button>
          </div>
        </div>
      </header>

      {/* Toolbar */}
      {(tab === "edit" || tab === "split") && (
        <div className="mx-auto mt-3 w-[min(1400px,calc(100%-1.5rem))]">
          <div className="glass flex flex-wrap items-center gap-1 rounded-xl px-2 py-1.5 text-xs">
            <TBtn onClick={() => insertAround("**")}>B</TBtn>
            <TBtn onClick={() => insertAround("*")} italic>I</TBtn>
            <TBtn onClick={() => insertAround("~~")}>S</TBtn>
            <TBtn onClick={() => insertAround("`")}>{"</>"}</TBtn>
            <Divider />
            <TBtn onClick={() => insertLine("# ")}>H1</TBtn>
            <TBtn onClick={() => insertLine("## ")}>H2</TBtn>
            <TBtn onClick={() => insertLine("### ")}>H3</TBtn>
            <Divider />
            <TBtn onClick={() => insertLine("- ")}>• List</TBtn>
            <TBtn onClick={() => insertLine("1. ")}>1. List</TBtn>
            <TBtn onClick={() => insertLine("> ")}>❝ Quote</TBtn>
            <Divider />
            <TBtn onClick={() => insertAround("[", "](https://)")}>Link</TBtn>
            <TBtn onClick={() => insertAround("$")}>∑ Math</TBtn>
            <TBtn onClick={() => insertAround("\n```python\n", "\n```\n")}>🐍 Python</TBtn>
          </div>
        </div>
      )}

      {/* Workspace */}
      <section className="mx-auto mt-3 w-[min(1400px,calc(100%-1.5rem))] pb-10">
        <div className={`grid gap-3 ${tab === "split" ? "lg:grid-cols-2" : "grid-cols-1"}`}>
          {(tab === "edit" || tab === "split") && (
            <div className="glass overflow-hidden rounded-2xl">
              <textarea
                ref={editorRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                spellCheck={false}
                className="scroll-clean h-[calc(100vh-220px)] w-full resize-none bg-transparent p-6 font-mono text-[14px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground"
                placeholder="# Start writing…"
              />
            </div>
          )}
          {(tab === "preview" || tab === "split") && (
            <div className="glass overflow-hidden rounded-2xl">
              <div className="scroll-clean h-[calc(100vh-220px)] overflow-y-auto px-7 py-6">
                <MarkdownPreview source={text} />
              </div>
            </div>
          )}
        </div>

        {/* Status */}
        <div className="mt-3 flex items-center justify-between px-2 text-[11px] text-muted-foreground">
          <span>Saved locally · {stats.words} words · {stats.chars} chars · {stats.lines} lines</span>
          <span className="hidden sm:inline">Drop a .md file anywhere to open · ⌘/Ctrl-S exports</span>
        </div>
      </section>

      {/* Drop overlay */}
      {dragOver && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-background/40 backdrop-blur-sm">
          <div className="glass-strong rounded-3xl border-2 border-dashed border-primary/60 px-10 py-8 text-center shadow-pop">
            <div className="text-lg font-semibold">Drop your markdown file</div>
            <div className="mt-1 text-sm text-muted-foreground">.md · .markdown · .txt</div>
          </div>
        </div>
      )}

      <KeyboardSave onSave={download} />
    </main>
  );
}

function TBtn({ children, onClick, italic }: { children: React.ReactNode; onClick: () => void; italic?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-lg px-2.5 py-1.5 text-foreground/80 transition hover:bg-accent hover:text-foreground ${italic ? "italic" : ""}`}
    >
      {children}
    </button>
  );
}
function Divider() { return <span className="mx-1 h-5 w-px bg-border" />; }

function KeyboardSave({ onSave }: { onSave: () => void }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        onSave();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onSave]);
  return null;
}
