import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MarkdownPreview, DEFAULT_FEATURES, type MdFeatures } from "@/components/MarkdownPreview";
import { RemoteCursors } from "@/components/RemoteCursors";
import { useCollab } from "@/lib/use-collab";
import { storeImage, inlineZettelImagesInHtml } from "@/lib/image-store";
import { pdfToMarkdownRich } from "@/lib/pdf-import";
import { ImageEditor } from "@/components/ImageEditor";
import { GUIDE_BEGINNER, GUIDE_ADVANCED, GUIDE_CHEATSHEET } from "@/lib/docs";
import { PresentationMode } from "@/components/PresentationMode";
import { LearnMode } from "@/components/LearnMode";
import { SettingsPanel } from "@/components/SettingsPanel";
import { ExportPanel } from "@/components/ExportPanel";
import { DocumentPanel } from "@/components/DocumentPanel";




export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "zet-tel — write, present, publish" },
      { name: "description", content: "zet-tel. One text for writing and presenting: markdown with LaTeX, diagrams and slides, free in your browser. Your words stay on your device." },
    ],
  }),
  component: Index,
});

const SAMPLE = `# zet-tel

*Zettel* — German for *a single page*. One text, two crafts: write it like a document, present it like slides. Separate slides with a line of three dashes, then press **Present**.

Nothing is uploaded. Your words live in this browser, shareable as a link that carries the text itself.

---

## Math, set beautifully

$$
\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}
$$

Inline math like $E = mc^2$ and inline code like \`const x = 42\` flow naturally with prose.

---

## Code and diagrams

\`\`\`ts
type Zettel<T> = { id: string; body: T };
const note: Zettel<string> = { id: "a1", body: "hello" };
\`\`\`

\`\`\`mermaid
flowchart LR
  A[Write] --> B{Render}
  B -->|markdown| C[Page]
  B -->|latex| D[Math]
  B -->|--- + Present| E[Slides]
\`\`\`

> Less interface. More page.

<!-- notes: This whole sample is one text. The dashes made the slides. -->
`;

const TEMPLATES: { id: string; name: string; hint: string; body: string }[] = [
  {
    id: "blank", name: "Blank page", hint: "A clean slate",
    body: `# Untitled\n\n`,
  },
  {
    id: "meeting", name: "Meeting notes", hint: "Agenda · decisions · actions",
    body: `# Meeting — ${new Date().toLocaleDateString()}\n\n**Attendees:** \n**Goal:** \n\n## Agenda\n1. \n2. \n3. \n\n## Decisions\n- \n\n## Action items\n- [ ] Owner · task · due\n- [ ] \n\n## Notes\n`,
  },
  {
    id: "daily", name: "Daily journal", hint: "Today · wins · tomorrow",
    body: `# ${new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}\n\n## Three things\n1. \n2. \n3. \n\n## Wins\n- \n\n## Friction\n- \n\n## Tomorrow\n- [ ] \n`,
  },
  {
    id: "spec", name: "Product spec", hint: "Problem · scope · risks",
    body: `# Spec — \n\n> **Status:** draft · **Owner:** · **Last updated:** ${new Date().toLocaleDateString()}\n\n## Problem\n\n## Goals & non-goals\n\n## Proposed solution\n\n## Open questions\n- \n\n## Risks\n| Risk | Likelihood | Mitigation |\n|---|---|---|\n|  |  |  |\n`,
  },
  {
    id: "math", name: "Math problem set", hint: "LaTeX-first",
    body: `# Problem set\n\n## 1.\n\nProve that for all $n \\in \\NN$,\n$$\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}.$$\n\n**Solution.** \n\n## 2.\n\nEvaluate $\\int_0^1 x^2\\,dx$.\n\n**Solution.** \n`,
  },
  {
    id: "readme", name: "README", hint: "OSS project starter",
    body: `# project-name\n\n> One-line tagline that sells it.\n\n## Install\n\n\`\`\`bash\nnpm i project-name\n\`\`\`\n\n## Usage\n\n\`\`\`ts\nimport { thing } from "project-name";\nthing();\n\`\`\`\n\n## License\nMIT\n`,
  },
];


type Mode = "write" | "read" | "split" | "live";
type Theme = "light" | "dark" | "auto";
type Version = { id: string; at: number; text: string; name: string; label?: string };

const LS = {
  doc: "zet.tel:doc",
  name: "zet.tel:name",
  mode: "zet.tel:mode",
  theme: "zet.tel:theme",
  font: "zet.tel:font",
  serif: "zet.tel:serif",
  focus: "zet.tel:focus",
  versions: "zet.tel:versions",
  features: "zet.tel:features",
  user: "zet.tel:user",
  live: "zet.tel:live",
  welcomed: "zet.tel:welcomed",
  typewriter: "zet.tel:typewriter",
};

type LiveConfig = {
  alwaysEditing: boolean;   // skip tap-to-edit, always show textarea
  autoPreview: boolean;     // return to preview on blur
  mobileDefault: boolean;   // default to live mode on phones
  showButton: boolean;      // show floating edit/preview button
};
const DEFAULT_LIVE: LiveConfig = {
  alwaysEditing: false,
  autoPreview: true,
  mobileDefault: true,
  showButton: true,
};

function Index() {
  const [text, setText] = useState(SAMPLE);
  const [filename, setFilename] = useState("zettel.md");
  const [mode, setMode] = useState<Mode>("split");
  const [theme, setTheme] = useState<Theme>("auto");
  const [fontSize, setFontSize] = useState(14);
  const [serifEditor, setSerifEditor] = useState(false);
  const [focus, setFocus] = useState(false);
  const [versions, setVersions] = useState<Version[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [menu, setMenu] = useState<null | "more" | "versions" | "share">(null);
  const [saved, setSaved] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [features, setFeatures] = useState<MdFeatures>(DEFAULT_FEATURES);
  const [userName, setUserName] = useState<string>("");
  const [editingImage, setEditingImage] = useState<File | null>(null);
  const [showToolbar, setShowToolbar] = useState(false);
  const [liveEditing, setLiveEditing] = useState(false);
  const [liveConfig, setLiveConfig] = useState<LiveConfig>(DEFAULT_LIVE);
  const [presentation, setPresentation] = useState(false);
  const [learn, setLearn] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [docPanelOpen, setDocPanelOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [typewriter, setTypewriter] = useState(false);




  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<number | null>(null);
  const snapTimer = useRef<number | null>(null);
  const lastSnapText = useRef<string>("");

  const collab = useCollab(text, setText);

  // Hydrate from localStorage / URL hash AFTER mount so SSR matches the client.
  useEffect(() => {
    try {
      // Shared doc via URL hash: #s=<base64(text)>
      const h = window.location.hash;
      if (h.startsWith("#s=")) {
        try {
          const decoded = decodeURIComponent(escape(atob(decodeURIComponent(h.slice(3)))));
          setText(decoded);
          setFilename("shared.md");
          history.replaceState(null, "", window.location.pathname);
        } catch {}
      } else if (h.startsWith("#room=")) {
        const room = decodeURIComponent(h.slice(6));
        // Defer until after mount so refs/state are ready
        setTimeout(() => { collab.start(room); flash(`Joined room ${room}`); }, 0);
      }
      const saved = h.startsWith("#s=") || h.startsWith("#room=") ? null : localStorage.getItem(LS.doc);
      if (saved !== null) {
        setText(saved);
        const name = localStorage.getItem(LS.name);
        if (name) setFilename(name);
      }
      const m = localStorage.getItem(LS.mode) as Mode | null;
      const t = localStorage.getItem(LS.theme) as Theme | null;
      const fs = Number(localStorage.getItem(LS.font));
      const se = localStorage.getItem(LS.serif);
      const fo = localStorage.getItem(LS.focus);
      const vs = localStorage.getItem(LS.versions);
      const fts = localStorage.getItem(LS.features);
      const un = localStorage.getItem(LS.user);
      const lv = localStorage.getItem(LS.live);
      const seenWelcome = localStorage.getItem(LS.welcomed);
      if (localStorage.getItem(LS.typewriter) === "1") setTypewriter(true);
      const liveCfg = lv ? { ...DEFAULT_LIVE, ...JSON.parse(lv) } : DEFAULT_LIVE;
      if (!seenWelcome && !saved && !h.startsWith("#room=") && !h.startsWith("#s=")) setWelcome(true);
      if (lv) setLiveConfig(liveCfg);
      if (m) setMode(m);
      else if (liveCfg.mobileDefault && typeof window !== "undefined" && window.innerWidth < 768) setMode("live");
      if (t) setTheme(t);
      if (fs && fs >= 12 && fs <= 22) setFontSize(fs);
      if (se) setSerifEditor(se === "1");
      if (fo) setFocus(fo === "1");
      if (vs) setVersions(JSON.parse(vs));
      if (fts) setFeatures({ ...DEFAULT_FEATURES, ...JSON.parse(fts) });
      if (un) setUserName(un);
      if (liveCfg.alwaysEditing) setLiveEditing(true);
    } catch {}
    setHydrated(true);
  }, []);


  // Theme
  useEffect(() => {
    if (!hydrated) return;
    const root = document.documentElement;
    const apply = () => {
      const want = theme === "auto"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
        : theme === "dark";
      root.classList.toggle("dark", want);
    };
    apply();
    if (theme === "auto") {
      const mql = window.matchMedia("(prefers-color-scheme: dark)");
      mql.addEventListener("change", apply);
      return () => mql.removeEventListener("change", apply);
    }
  }, [theme, hydrated]);

  // Debounced autosave
  useEffect(() => {
    if (!hydrated) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      try {
        localStorage.setItem(LS.doc, text);
        localStorage.setItem(LS.name, filename);
        setSaved(Date.now());
      } catch {}
    }, 400);
    return () => { if (saveTimer.current) window.clearTimeout(saveTimer.current); };
  }, [text, filename, hydrated]);

  // Persist small settings instantly
  useEffect(() => { if (hydrated) try { localStorage.setItem(LS.mode, mode); } catch {} }, [mode, hydrated]);
  useEffect(() => { if (hydrated) try { localStorage.setItem(LS.theme, theme); } catch {} }, [theme, hydrated]);
  useEffect(() => { if (hydrated) try { localStorage.setItem(LS.font, String(fontSize)); } catch {} }, [fontSize, hydrated]);
  useEffect(() => { if (hydrated) try { localStorage.setItem(LS.serif, serifEditor ? "1" : "0"); } catch {} }, [serifEditor, hydrated]);
  useEffect(() => { if (hydrated) try { localStorage.setItem(LS.focus, focus ? "1" : "0"); } catch {} }, [focus, hydrated]);
  useEffect(() => { if (hydrated) try { localStorage.setItem(LS.versions, JSON.stringify(versions.slice(0, 50))); } catch {} }, [versions, hydrated]);
  useEffect(() => { if (hydrated) try { localStorage.setItem(LS.features, JSON.stringify(features)); } catch {} }, [features, hydrated]);
  useEffect(() => { if (hydrated && userName) try { localStorage.setItem(LS.user, userName); collab.setName(userName); } catch {} }, [userName, hydrated]);
  useEffect(() => { if (hydrated) try { localStorage.setItem(LS.live, JSON.stringify(liveConfig)); } catch {} }, [liveConfig, hydrated]);
  useEffect(() => { if (hydrated) try { localStorage.setItem(LS.typewriter, typewriter ? "1" : "0"); } catch {} }, [typewriter, hydrated]);

  // Auto-snapshot every 2 min if content changed meaningfully
  useEffect(() => {
    if (!hydrated) return;
    if (snapTimer.current) window.clearInterval(snapTimer.current);
    snapTimer.current = window.setInterval(() => {
      if (text && text !== lastSnapText.current && Math.abs(text.length - lastSnapText.current.length) > 40) {
        snapshot("auto");
      }
    }, 120_000);
    return () => { if (snapTimer.current) window.clearInterval(snapTimer.current); };
  }, [text, filename, hydrated]);

  const stats = useMemo(() => {
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    const chars = text.length;
    const minutes = Math.max(1, Math.round(words / 220));
    return { words, chars, minutes };
  }, [text]);

  const flash = (s: string) => {
    setToast(s);
    window.setTimeout(() => setToast((t) => (t === s ? null : t)), 1800);
  };

  const snapshot = useCallback((label?: string) => {
    const v: Version = { id: Math.random().toString(36).slice(2, 9), at: Date.now(), text, name: filename, label };
    lastSnapText.current = text;
    setVersions((prev) => [v, ...prev].slice(0, 50));
    if (label !== "auto") flash("Snapshot saved");
  }, [text, filename]);

  const restore = (v: Version) => {
    snapshot("before restore");
    setText(v.text);
    setFilename(v.name);
    setMenu(null);
    flash("Version restored");
  };

  const openFile = (file: File) => {
    const name = file.name.toLowerCase();
    // Image files → open the editor first.
    if (file.type.startsWith("image/")) { setEditingImage(file); return; }
    // PDF → extract text into markdown.
    if (name.endsWith(".pdf") || file.type === "application/pdf") {
      flash("Importing PDF…");
      pdfToMarkdownRich(file).then((res) => {
        snapshot("before pdf import");
        setText(res.markdown);
        setFilename(file.name.replace(/\.pdf$/i, ".md"));
        flash(`PDF imported — ${res.pages} pages, ${res.images} image${res.images === 1 ? "" : "s"}`);
      }).catch((e: any) => flash(`PDF failed: ${e?.message ?? e}`));
      return;
    }
    // JSON bundle (exported from zet.tel) restores text + versions + features.
    if (name.endsWith(".json")) {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(String(reader.result ?? "{}"));
          if (typeof data?.text === "string") {
            snapshot("before import");
            setText(data.text);
            if (typeof data.filename === "string") setFilename(data.filename);
            if (data.features) setFeatures({ ...DEFAULT_FEATURES, ...data.features });
            if (Array.isArray(data.versions)) setVersions(data.versions.slice(0, 50));
            flash("Bundle imported");
          } else { flash("Not a zet.tel bundle"); }
        } catch { flash("Invalid JSON bundle"); }
      };
      reader.readAsText(file);
      return;
    }
    // .html → strip body, keep raw HTML inside doc (renders with inline-HTML on).
    if (name.endsWith(".html") || name.endsWith(".htm")) {
      const reader = new FileReader();
      reader.onload = () => {
        const html = String(reader.result ?? "");
        const body = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html;
        snapshot("before open");
        setText(body.trim());
        setFilename(file.name.replace(/\.html?$/i, ".md"));
      };
      reader.readAsText(file);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      snapshot("before open");
      setText(String(reader.result ?? ""));
      setFilename(file.name);
    };
    reader.readAsText(file);
  };


  const insertImageFile = async (file: File) => {
    let ref: string;
    let size = file.size;
    try {
      const stored = await storeImage(file);
      ref = stored.url; // zettel://img/<hash>
    } catch {
      // Fallback to data URL if IndexedDB is unavailable.
      ref = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result ?? ""));
        r.onerror = rej;
        r.readAsDataURL(file);
      });
    }
    const alt = file.name.replace(/\.[^.]+$/, "") || "image";
    const md = `\n\n![${alt}](${ref})\n\n`;
    const ta = editorRef.current;
    if (ta && document.activeElement === ta) {
      const s = ta.selectionStart;
      setText(text.slice(0, s) + md + text.slice(s));
      requestAnimationFrame(() => ta.setSelectionRange(s + md.length, s + md.length));
    } else {
      setText((t) => t + md);
    }
    flash(`Embedded ${(size / 1024).toFixed(0)} KB image`);
  };

  const pickImage = () => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "image/*";
    inp.onchange = () => { const f = inp.files?.[0]; if (f) setEditingImage(f); };
    inp.click();
  };


  const onPaste: React.ClipboardEventHandler<HTMLTextAreaElement> = (e) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const img = items.find((it) => it.type.startsWith("image/"));
    if (img) {
      const f = img.getAsFile();
      if (f) { e.preventDefault(); setEditingImage(f); }
    }
  };

  const downloadMd = () => {
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename.endsWith(".md") ? filename : `${filename || "zettel"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadBundle = () => {
    const data = { version: 1, app: "zet.tel", filename, text, features, versions, exportedAt: Date.now() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = (filename.replace(/\.md$/, "") || "zettel") + ".zet.json";
    a.click();
    URL.revokeObjectURL(url);
    flash("Bundle exported");
  };

  const downloadPptx = async () => {
    try {
      const mod = await import("pptxgenjs");
      const PptxGenJS = (mod as any).default ?? mod;
      const pptx = new PptxGenJS();
      pptx.title = filename.replace(/\.md$/i, "");
      pptx.author = "zet-tel";
      pptx.layout = "LAYOUT_WIDE";
      const explicit = text.split(/\n\s*---\s*\n/g).map((s) => s.trim()).filter(Boolean);
      const chunks = explicit.length > 1 ? explicit : text.split(/\n(?=#{1,2}\s+)/g).map((s) => s.trim()).filter(Boolean);
      const slides = (chunks.length ? chunks : [text]).map((body, i) => ({
        title: body.match(/^#{1,3}\s+(.+)$/m)?.[1]?.trim() || `Slide ${i + 1}`,
        body,
      }));
      slides.forEach((s) => {
        const slide = pptx.addSlide();
        const body = s.body
          .replace(/^#{1,6}\s+.*$/m, "")
          .replace(/```[\s\S]*?```/g, (m) => m.replace(/```/g, "").trim())
          .replace(/^\s*[-*]\s+/gm, "• ")
          .replace(/\*\*(.+?)\*\*/g, "$1")
          .replace(/\*(.+?)\*/g, "$1")
          .replace(/`([^`]+)`/g, "$1")
          .replace(/!\[[^\]]*]\([^)]+\)/g, "")
          .replace(/\[([^\]]+)]\(([^)]+)\)/g, "$1")
          .trim();
        slide.addText(s.title, { x: 0.5, y: 0.4, w: 12.3, h: 1.0, fontSize: 36, bold: true, fontFace: "Georgia", color: "2B2620" });
        slide.addText(body || " ", { x: 0.5, y: 1.6, w: 12.3, h: 5.4, fontSize: 20, fontFace: "Georgia", color: "2B2620", valign: "top", paraSpaceAfter: 8 });
      });
      await pptx.writeFile({ fileName: `${filename.replace(/\.md$/i, "") || "presentation"}.pptx` });
      flash("PowerPoint exported");
    } catch (e: any) {
      flash(`PPTX failed: ${e?.message ?? e}`);
    }
  };
  const renderHtml = () => renderToStaticMarkup(<MarkdownPreview source={text} features={features} />);

  const EXPORT_HEAD = `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.10/dist/katex.min.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/highlight.js@11.10.0/styles/github.min.css">`;

  const downloadHtml = async (opts: { selfContained: boolean; theme: "light" | "dark" } = { selfContained: true, theme: "light" }) => {
    let body = renderHtml();
    if (opts.selfContained) body = await inlineZettelImagesInHtml(body);
    const dark = opts.theme === "dark";
    const colors = dark
      ? "background:#171410;color:#f0e8d8"
      : "background:#f7f2e9;color:#2b2620";
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(filename)}</title>
${EXPORT_HEAD}
<style>body{max-width:760px;margin:48px auto;padding:0 20px;${colors};font-family:Newsreader,Georgia,serif;line-height:1.7}h1,h2,h3{font-family:Georgia,serif}pre{background:#201b15;color:#f0e8d8;padding:14px;border-radius:12px;overflow-x:auto;font-size:13px}code{font-family:JetBrains Mono,ui-monospace,monospace}:not(pre)>code{background:${dark ? "#2b241b" : "#efe7d8"};padding:.1em .35em;border-radius:4px;font-size:.9em}blockquote{border-left:3px solid #b08d4f;padding:.2em 1em;color:${dark ? "#a99c86" : "#7a6f5f"};font-style:italic}img,svg{max-width:100%;border-radius:10px}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid rgba(176,141,79,.4);padding:6px 10px;text-align:left}</style>
</head><body>${body}</body></html>`;
    triggerDownload(html, "text/html;charset=utf-8", `${(filename.replace(/\.md$/, "") || "zettel")}.html`);
    flash("HTML exported");
  };

  const downloadTxt = () => {
    const stripped = text
      .replace(/```[\s\S]*?```/g, "")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/[*_~]+/g, "")
      .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/^#+\s*/gm, "");
    triggerDownload(stripped, "text/plain;charset=utf-8", `${(filename.replace(/\.md$/, "") || "zettel")}.txt`);
    flash("Plain text exported");
  };

  const copyRich = async () => {
    try {
      const body = await inlineZettelImagesInHtml(renderHtml());
      const html = `<div>${body}</div>`;
      const blob = new Blob([html], { type: "text/html" });
      const textBlob = new Blob([text], { type: "text/plain" });
      // @ts-ignore
      const item = new ClipboardItem({ "text/html": blob, "text/plain": textBlob });
      // @ts-ignore
      await navigator.clipboard.write([item]);
      flash("Rich text copied — paste into email or docs");
    } catch (e: any) {
      flash(`Couldn't copy: ${e?.message ?? e}`);
    }
  };

  function triggerDownload(content: string, type: string, name: string) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  const downloadPdf = async (opts: { cover: boolean } = { cover: true }) => {
    const body = await inlineZettelImagesInHtml(renderHtml());
    const title = filename.replace(/\.md$/, "") || "Zettel";
    const dateStr = new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
    const cover = opts.cover ? `<section class="cover">
  <div class="top">zet-tel</div>
  <div class="title">${escapeHtml(title)}</div>
  <div class="meta"><span>${dateStr}</span><span>${stats.words.toLocaleString()} words · ${stats.minutes} min read</span></div>
</section>` : "";
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
${EXPORT_HEAD}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,400&display=swap">
<style>
  @page { size: A4; margin: 22mm 20mm 24mm 20mm; @bottom-right { content: counter(page) " / " counter(pages); font-family: Inter, sans-serif; font-size: 9pt; color: #888; } @bottom-left { content: "${escapeHtml(title)}"; font-family: Inter, sans-serif; font-size: 9pt; color: #888; } }
  @page :first { @bottom-left { content: ""; } @bottom-right { content: ""; } }
  * { box-sizing: border-box; }
  html, body { background: #f7f2e9; }
  body { margin: 0; font-family: Newsreader, Georgia, serif; line-height: 1.72; color: #2b2620; font-size: 11.5pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .cover { height: calc(297mm - 46mm); display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; }
  .cover .top { font-family: Inter, sans-serif; font-size: 9.5pt; letter-spacing: .14em; text-transform: uppercase; color: #777; }
  .cover .title { font-family: Georgia, serif; font-weight: 600; font-size: 36pt; line-height: 1.05; color: #2b2620; border-bottom: 2px solid #b08d4f; padding-bottom: 14px; }
  .cover .meta { font-family: Inter, sans-serif; font-size: 10pt; color: #555; display: flex; justify-content: space-between; border-top: 1px solid #e6e6e6; padding-top: 10px; }
  .doc { max-width: 165mm; margin: 0 auto; }
  h1, h2, h3, h4, h5 { font-family: Georgia, serif; color: #2b2620; break-after: avoid; page-break-after: avoid; }
  h1 { font-size: 22pt; margin: 0 0 .5em; font-weight: 650; }
  h2 { font-size: 15pt; margin: 1.6em 0 .4em; font-weight: 600; border-bottom: 1px solid #ececec; padding-bottom: .25em; }
  h3 { font-size: 12.5pt; margin: 1.4em 0 .3em; font-weight: 600; }
  h4 { font-size: 11pt; margin: 1.2em 0 .25em; font-weight: 600; color: #333; }
  p { margin: .55em 0; orphans: 3; widows: 3; }
  a { color: #b08d4f; text-decoration: none; }
  ul, ol { padding-left: 1.3em; margin: .55em 0; }
  li { margin: .2em 0; }
  blockquote { margin: 1em 0; padding: .35em 1.1em; border-left: 3px solid #b08d4f; color: #7a6f5f; font-style: italic; background: #fffcf5; }
  pre, table, blockquote, img, svg, .katex-display { break-inside: avoid; page-break-inside: avoid; }
  :not(pre) > code { font-family: 'JetBrains Mono', ui-monospace, monospace; background: #f3f3f5; padding: .08em .35em; border-radius: 4px; font-size: .88em; }
  pre { background: #201b15; color: #f0e8d8; padding: 14px 16px; border-radius: 10px; overflow: hidden; white-space: pre-wrap; word-break: break-word; font-size: 9.2pt; line-height: 1.55; border: 1px solid #ececec; }
  pre code { background: transparent !important; padding: 0; color: inherit; font-size: inherit; font-family: 'JetBrains Mono', ui-monospace, monospace; }
  img, svg { max-width: 100%; display: block; margin: 1em auto; }
  table { width: 100%; border-collapse: collapse; margin: 1em 0; font-size: 10pt; }
  th, td { border: 1px solid #e1e1e4; padding: 6px 10px; text-align: left; vertical-align: top; }
  th { background: #f6f6f8; font-family: Inter, sans-serif; font-weight: 600; }
  hr { border: none; border-top: 1px solid #e6e6e6; margin: 1.6em 0; }
  .katex-display { margin: 1em 0; }
  h1 a, h2 a, h3 a, h4 a { color: inherit; text-decoration: none; }
  .not-prose > div:first-child { display: none !important; }
  .not-prose { background: transparent !important; border: none !important; box-shadow: none !important; padding: 0 !important; color: inherit !important; }
</style>
</head><body>
${cover}
<article class="doc">${body}</article>
</body></html>`;

    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0";
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) { document.body.removeChild(iframe); flash("PDF export failed"); return; }
    doc.open();
    doc.write(html);
    doc.close();

    const win = iframe.contentWindow!;
    const trigger = async () => {
      try { await (doc as any).fonts?.ready; } catch {}
      setTimeout(() => {
        try { win.focus(); win.print(); } catch {}
        setTimeout(() => { try { document.body.removeChild(iframe); } catch {} }, 1000);
      }, 350);
    };
    if (doc.readyState === "complete") trigger();
    else win.addEventListener("load", trigger);
    flash("Opening print dialog…");
  };


  const copyMarkdown = async () => {
    await navigator.clipboard.writeText(text);
    flash("Markdown copied");
  };

  const shareLink = async () => {
    try {
      const enc = encodeURIComponent(btoa(unescape(encodeURIComponent(text))));
      const url = `${window.location.origin}${window.location.pathname}#s=${enc}`;
      if (url.length > 7500) {
        flash("Doc too large to share via link");
        return url;
      }
      await navigator.clipboard.writeText(url);
      flash("Share link copied");
      return url;
    } catch {
      flash("Could not create link");
      return "";
    }
  };

  const dismissWelcome = () => {
    setWelcome(false);
    try { localStorage.setItem(LS.welcomed, "1"); } catch {}
  };

  const startCollaboration = async () => {
    let room = collab.state.room;
    if (!collab.state.enabled) room = await collab.start();
    if (room) {
      const url = `${window.location.origin}${window.location.pathname}#room=${encodeURIComponent(room)}`;
      try { await navigator.clipboard.writeText(url); flash("Collaboration room copied"); } catch { flash(url); }
    }
    setMenu(null);
  };

  const openGuide = (kind: "beginner" | "advanced" | "cheatsheet") => {
    const guide = kind === "beginner" ? GUIDE_BEGINNER : kind === "advanced" ? GUIDE_ADVANCED : GUIDE_CHEATSHEET;
    snapshot("before guide");
    setText(guide);
    setFilename(kind === "beginner" ? "getting-started.md" : kind === "advanced" ? "advanced.md" : "cheatsheet.md");
    setLearn(false);
    setMenu(null);
    dismissWelcome();
    flash("Guide opened");
  };

  // Keyboard
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      // F5 opens presentation regardless of modifiers
      if (e.key === "F5") { e.preventDefault(); setPresentation(true); return; }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === "s") { e.preventDefault(); downloadMd(); }
      else if (e.shiftKey && k === "p") { e.preventDefault(); downloadPdf(); }
      else if (k === "p") { e.preventDefault(); setMode((m) => (m === "write" ? "split" : m === "split" ? "read" : m === "read" ? "live" : "write")); }
      else if (k === "b") { e.preventDefault(); wrap("**"); }
      else if (k === "i") { e.preventDefault(); wrap("*"); }
      else if (k === "k") { e.preventDefault(); shareLink(); }
      else if (e.shiftKey && k === "f") { e.preventDefault(); setSearchOpen((v) => !v); }
      else if (e.altKey && k === "t") { e.preventDefault(); setTypewriter((v) => !v); }
      else if (k === "." ) { e.preventDefault(); setFocus((f) => !f); }
      else if (e.shiftKey && k === "s") { e.preventDefault(); snapshot("manual"); }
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

  // Typewriter mode: keep the caret line near the vertical centre.
  const centreCaret = (ta: HTMLTextAreaElement | null) => {
    if (!typewriter || !ta) return;
    const upto = ta.value.slice(0, ta.selectionStart);
    const line = upto.split("\n").length - 1;
    const lineHeight = fontSize * 1.7;
    ta.scrollTop = Math.max(0, line * lineHeight - ta.clientHeight / 2 + lineHeight);
  };

  // Apply a line-prefix to every line in the current selection (or current line).
  const linePrefix = (prefix: string | ((i: number) => string)) => {
    const ta = editorRef.current;
    if (!ta) return;
    const s = ta.selectionStart, e = ta.selectionEnd;
    const start = text.lastIndexOf("\n", s - 1) + 1;
    const end = (() => { const n = text.indexOf("\n", e); return n === -1 ? text.length : n; })();
    const block = text.slice(start, end);
    const lines = block.split("\n");
    const out = lines.map((l, i) => (typeof prefix === "string" ? prefix : prefix(i)) + l).join("\n");
    const next = text.slice(0, start) + out + text.slice(end);
    setText(next);
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(start, start + out.length); });
  };

  const insertBlock = (snippet: string) => {
    const ta = editorRef.current;
    if (!ta) { setText(text + "\n\n" + snippet + "\n"); return; }
    const s = ta.selectionStart;
    const before = text.slice(0, s);
    const after = text.slice(s);
    const needsNL = before && !before.endsWith("\n\n") ? (before.endsWith("\n") ? "\n" : "\n\n") : "";
    const insert = needsNL + snippet + "\n\n";
    setText(before + insert + after);
    const pos = before.length + insert.length;
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(pos, pos); });
  };

  const insertLink = () => {
    const ta = editorRef.current;
    const sel = ta ? text.slice(ta.selectionStart, ta.selectionEnd) : "";
    const url = window.prompt("Link URL", "https://");
    if (!url) return;
    const label = sel || window.prompt("Link text", "link") || "link";
    if (ta && document.activeElement === ta) {
      const s = ta.selectionStart, e = ta.selectionEnd;
      const md = `[${label}](${url})`;
      setText(text.slice(0, s) + md + text.slice(e));
      requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(s + md.length, s + md.length); });
    } else {
      insertBlock(`[${label}](${url})`);
    }
  };


  const onKey: React.KeyboardEventHandler<HTMLTextAreaElement> = (e) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = e.currentTarget;
      const s = ta.selectionStart;
      setText(text.slice(0, s) + "  " + text.slice(s));
      requestAnimationFrame(() => ta.setSelectionRange(s + 2, s + 2));
    }
  };

  const showSplit = mode === "split";

  return (
    <main
      className="min-h-[100dvh]"
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files?.[0]; if (f) openFile(f); }}
    >
      {/* Header — floating glass pill */}
      {!focus && (
        <header className="fixed inset-x-0 top-0 z-30 px-2 pt-2 sm:pt-3">
          <div className="glass mx-auto flex h-12 w-full max-w-[1100px] items-center gap-2 rounded-2xl px-2.5 sm:px-3">
            <button
              onClick={() => { setWelcome(true); setMenu(null); }}
              className="hidden rounded-lg px-2 py-1 text-sm font-semibold tracking-tight hover:bg-muted sm:block"
            >
              zet-tel
            </button>
            <input
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              spellCheck={false}
              className="min-w-0 flex-1 truncate bg-transparent text-[13px] text-foreground/90 outline-none placeholder:text-muted-foreground"
              placeholder="untitled.md"
            />

            {/* Saved chip */}
            <span className="hidden items-center gap-1.5 rounded-full bg-muted/60 px-2 py-0.5 text-[10.5px] text-muted-foreground md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500/80" />
              {hydrated && saved ? `Saved ${timeAgo(saved)}` : "Autosave"}
            </span>

            {collab.state.enabled && (
              <span
                className="hidden items-center gap-1.5 rounded-full bg-primary/10 px-2 py-0.5 text-[10.5px] font-medium text-primary md:inline-flex"
                title={`Cloud room: ${collab.state.room} · ${collab.state.status}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${collab.state.status === "connected" ? "bg-primary" : "bg-amber-500 animate-pulse"}`} />
                Live · {collab.state.peers}
              </span>
            )}

            <div className="hidden items-center gap-0.5 rounded-full bg-muted/60 p-0.5 text-[11px] sm:flex">
              {(["write", "split", "read", "live"] as Mode[]).map((m) => (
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

            <button
              onClick={() => setPresentation(true)}
              title="Present as slides"
              className="hidden h-7 items-center gap-1 rounded-full bg-foreground px-2.5 text-[11px] font-medium text-background transition hover:opacity-90 sm:inline-flex"
            >
              <PresentIcon /> Present
            </button>
            <button
              onClick={() => setLearn(true)}
              title="Learn markdown"
              className="hidden h-7 items-center gap-1 rounded-full bg-muted px-2.5 text-[11px] font-medium text-foreground transition hover:bg-accent sm:inline-flex"
            >
              Learn
            </button>

            <IconBtn label="Search all local texts (⇧⌘F)" onClick={() => setSearchOpen(true)}><SearchIcon /></IconBtn>
            <IconBtn className="hidden sm:flex" label="Typewriter mode (⌥⌘T)" onClick={() => { setTypewriter((v) => !v); flash(typewriter ? "Typewriter off" : "Typewriter on — caret stays centred"); }}><TypewriterIcon active={typewriter} /></IconBtn>
            <IconBtn label="Share" onClick={() => setMenu(menu === "share" ? null : "share")}><ShareIcon /></IconBtn>
            <IconBtn label="Document menu" onClick={() => setDocPanelOpen(true)}><DotsIcon /></IconBtn>
            <IconBtn className="hidden sm:flex" label="Settings" onClick={() => setSettingsOpen(true)}><GearIcon /></IconBtn>

            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.markdown,.txt,.json,.html,.htm,.pdf,image/*,application/pdf,text/markdown,text/plain"
              hidden
              onChange={(e) => { const f = e.target.files?.[0]; if (f) openFile(f); e.currentTarget.value = ""; }}
            />
          </div>

          {/* Mobile mode tabs */}
          <div className="mx-auto mt-1.5 flex w-full max-w-[1100px] items-center justify-center px-1 sm:hidden">
            <div className="flex items-center gap-0.5 rounded-full bg-muted/60 p-0.5 text-[11px]">
              {(["write", "split", "read", "live"] as Mode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`rounded-full px-3 py-1 capitalize transition ${
                    mode === m ? "bg-background text-foreground shadow-soft" : "text-muted-foreground"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Dropdowns */}


          {menu === "share" && (
            <Popover onClose={() => setMenu(null)} alignRight wide>
              <div className="px-2.5 pb-1 pt-1 text-[10.5px] uppercase tracking-wider text-muted-foreground">Share & collaborate</div>
              <MenuItem onClick={startCollaboration} hint="multi-device">{collab.state.enabled ? "Copy room link" : "Start room"}</MenuItem>
              <MenuItem onClick={() => { shareLink(); setMenu(null); }} hint="snapshot">Copy read-only link</MenuItem>
              <MenuItem onClick={() => { copyMarkdown(); setMenu(null); }}>Copy markdown</MenuItem>
              <MenuItem onClick={() => { setExportOpen(true); setMenu(null); }}>Open export panel…</MenuItem>
              {collab.state.enabled && (
                <>
                  <Sep />
                  <MenuItem onClick={() => { const room = collab.state.room; collab.stop(); setTimeout(() => collab.start(room ?? undefined), 120); setMenu(null); flash("Reconnecting…"); }}>Reconnect room</MenuItem>
                  <MenuItem onClick={() => { collab.stop(); setMenu(null); flash("Collaboration ended"); }}>End room</MenuItem>
                </>
              )}
            </Popover>
          )}

          {menu === "versions" && (
            <Popover onClose={() => setMenu(null)} alignRight wide>
              <div className="flex items-center justify-between px-2.5 pb-1 pt-1">
                <span className="text-[10.5px] uppercase tracking-wider text-muted-foreground">History</span>
                <button
                  onClick={() => snapshot("manual")}
                  className="rounded-full bg-foreground px-2 py-0.5 text-[10.5px] font-medium text-background"
                >
                  + Snapshot
                </button>
              </div>
              {versions.length === 0 ? (
                <div className="px-2.5 py-4 text-[12px] text-muted-foreground">No snapshots yet. Auto-saves every couple minutes when you change a lot, or hit ⇧⌘S.</div>
              ) : (
                <div className="max-h-[60vh] overflow-y-auto scroll-clean">
                  {versions.map((v) => (
                    <div key={v.id} className="group flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 hover:bg-accent">
                      <div className="min-w-0">
                        <div className="truncate text-[12.5px] text-foreground/90">{v.name} <span className="text-muted-foreground">· {v.label ?? "snapshot"}</span></div>
                        <div className="text-[10.5px] text-muted-foreground">{new Date(v.at).toLocaleString()} · {v.text.length} chars</div>
                      </div>
                      <div className="flex shrink-0 gap-1 opacity-60 group-hover:opacity-100">
                        <button onClick={() => restore(v)} className="rounded-md bg-muted px-2 py-0.5 text-[11px] hover:bg-accent">Restore</button>
                        <button onClick={() => setVersions((p) => p.filter((x) => x.id !== v.id))} className="rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground hover:text-destructive">✕</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Popover>
          )}
        </header>
      )}

      {/* Page */}
      <section className={`mx-auto w-full max-w-[1100px] px-3 sm:px-5 ${focus ? "pt-6" : "pt-24 sm:pt-20"} pb-14`}>
        <div className={`grid gap-4 ${showSplit ? "md:grid-cols-2" : "grid-cols-1"}`}>
          {mode === "live" && (
            <div className="relative">
              {liveEditing ? (
                <textarea
                  ref={editorRef}
                  autoFocus
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={onKey}
                  onPaste={onPaste}
                  onBlur={() => { if (liveConfig.autoPreview && !liveConfig.alwaysEditing) setLiveEditing(false); }}
                  spellCheck={false}
                  placeholder="Tap and start writing…"
                  style={{ fontSize: `${fontSize}px`, fontFamily: serifEditor ? "var(--font-serif)" : "var(--font-mono)" }}
                  className="scroll-clean h-[calc(100dvh-10rem)] w-full resize-none bg-transparent leading-[1.7] text-foreground/90 outline-none placeholder:text-muted-foreground/60"
                />
              ) : (
                <div
                  onClick={() => setLiveEditing(true)}
                  className="scroll-clean h-[calc(100dvh-10rem)] cursor-text overflow-y-auto pr-1"
                  role="textbox"
                  aria-label="Tap to edit"
                >
                  {text.trim() ? (
                    <MarkdownPreview source={text} features={features} />
                  ) : (
                    <p className="pt-12 text-center text-muted-foreground/70">Tap to start writing…</p>
                  )}
                </div>
              )}
              {liveConfig.showButton && (
                <button
                  onMouseDown={(e) => { e.preventDefault(); setLiveEditing((v) => !v); }}
                  aria-label={liveEditing ? "Preview" : "Edit"}
                  className="glass-strong fixed bottom-16 right-4 z-30 inline-flex h-12 items-center gap-2 rounded-full px-4 text-[13px] font-medium shadow-pop transition hover:scale-[1.03] active:scale-[0.98]"
                >
                  {liveEditing ? <><EyeIcon /> Preview</> : <><PencilIcon /> Edit</>}
                </button>
              )}
            </div>
          )}

          {(mode === "write" || mode === "split") && (
            <div className="relative">
              {showToolbar && !focus && (
                <div className="mb-2 flex flex-wrap items-center gap-1 rounded-xl border border-border/60 bg-muted/30 p-1 text-[12px]">
                  <TB title="Heading" onClick={() => linePrefix("## ")}>H</TB>
                  <TB title="Bold ⌘B" onClick={() => wrap("**")}><b>B</b></TB>
                  <TB title="Italic ⌘I" onClick={() => wrap("*")}><i>I</i></TB>
                  <TB title="Strike" onClick={() => wrap("~~")}><s>S</s></TB>
                  <TB title="Inline code" onClick={() => wrap("`")}><code>{"<>"}</code></TB>
                  <TBSep />
                  <TB title="Bulleted list" onClick={() => linePrefix("- ")}>•</TB>
                  <TB title="Numbered list" onClick={() => linePrefix((i) => `${i + 1}. `)}>1.</TB>
                  <TB title="Task list" onClick={() => linePrefix("- [ ] ")}>☐</TB>
                  <TB title="Quote" onClick={() => linePrefix("> ")}>“”</TB>
                  <TBSep />
                  <TB title="Link" onClick={insertLink}>Link</TB>
                  <TB title="Image (edit, paste or drop)" onClick={pickImage}>Img</TB>
                  <TB title="Table" onClick={() => insertBlock("| col 1 | col 2 | col 3 |\n|---|---|---|\n|   |   |   |")}>Table</TB>
                  <TB title="Slide break — new slide in Present mode" onClick={() => insertBlock("---")}>Slide</TB>
                  <TB title="Horizontal rule" onClick={() => insertBlock("---")}>―</TB>
                  <TBSep />
                  <TB title="Code block" onClick={() => insertBlock("```ts\n\n```")}>{"{ }"}</TB>
                  <TB title="Python (runnable)" onClick={() => insertBlock("```python\nprint('hello')\n```")}>py</TB>
                  <TB title="Mermaid diagram" onClick={() => insertBlock("```mermaid\nflowchart LR\n  A --> B\n```")}>◇</TB>
                  <TB title="Math block" onClick={() => insertBlock("$$\n\n$$")}>∑</TB>
                  <TB title="Details / collapsible" onClick={() => insertBlock("<details>\n  <summary>Summary</summary>\n\n  Hidden content.\n\n</details>")}>▸</TB>
                  <span className="ml-auto flex items-center gap-1 pr-1 text-muted-foreground">
                    <button onClick={() => setShowToolbar(false)} title="Hide toolbar" className="rounded px-1.5 py-0.5 text-[11px] hover:bg-muted">×</button>
                  </span>
                </div>
              )}
              {!showToolbar && !focus && (
                <button onClick={() => setShowToolbar(true)} className="absolute -top-1 right-0 z-10 hidden rounded-full bg-muted px-2 py-0.5 text-[10.5px] text-muted-foreground hover:text-foreground sm:block">
                  Show toolbar
                </button>
              )}
              <textarea
                ref={editorRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={onKey}
                onPaste={onPaste}
                onSelect={(e) => { collab.updateSelection(e.currentTarget.selectionStart, e.currentTarget.selectionEnd); centreCaret(e.currentTarget); }}
                onKeyUp={(e) => { collab.updateSelection(e.currentTarget.selectionStart, e.currentTarget.selectionEnd); centreCaret(e.currentTarget); }}
                onClick={(e) => { collab.updateSelection(e.currentTarget.selectionStart, e.currentTarget.selectionEnd); centreCaret(e.currentTarget); }}
                spellCheck={false}
                placeholder="Begin your zettel…"
                style={{ fontSize: `${fontSize}px`, fontFamily: serifEditor ? "var(--font-serif)" : "var(--font-mono)", paddingTop: typewriter ? "38vh" : undefined, paddingBottom: typewriter ? "38vh" : undefined }}
                className={`scroll-clean ${showToolbar && !focus ? "h-[calc(100dvh-12rem)] sm:h-[calc(100dvh-11rem)]" : "h-[calc(100dvh-9rem)] sm:h-[calc(100dvh-8rem)]"} w-full resize-none bg-transparent leading-[1.7] text-foreground/90 outline-none placeholder:text-muted-foreground/60`}
              />
              {collab.state.enabled && collab.state.remotes.length > 0 && (
                <RemoteCursors
                  textareaRef={editorRef}
                  text={text}
                  peers={collab.state.remotes}
                  fontSize={fontSize}
                  fontFamily={serifEditor ? "serif" : "mono"}
                />
              )}
            </div>
          )}

          {(mode === "read" || mode === "split") && (
            <div className="scroll-clean h-[calc(100dvh-9rem)] sm:h-[calc(100dvh-8rem)] overflow-y-auto pr-1">
              <MarkdownPreview source={text} features={features} />
            </div>
          )}
        </div>

      </section>

      {/* Footer */}
      {!focus && (
        <footer className="fixed inset-x-0 bottom-0 z-20 pointer-events-none px-3">
          <div className="mx-auto flex h-8 w-full max-w-[1100px] items-center justify-between text-[10.5px] text-muted-foreground">
            <span>{stats.words} words · {stats.chars} chars · {stats.minutes} min</span>
            <span className="hidden sm:inline">⌘P view · ⇧⌘F search · ⌘S export · ⌘K share · ⌘. focus · F5 present</span>
          </div>
        </footer>
      )}

      {/* Drag overlay */}
      {dragOver && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-background/50 backdrop-blur-sm">
          <div className="glass-strong rounded-2xl border border-dashed border-foreground/30 px-8 py-6 text-center">
            <div className="text-base font-medium tracking-tight">Drop your page</div>
            <div className="mt-0.5 text-xs text-muted-foreground">.md · .markdown · .txt</div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-10 z-50 flex justify-center">
          <div className="glass-strong rounded-full px-4 py-1.5 text-[12px] text-foreground shadow-pop">{toast}</div>
        </div>
      )}

      {/* Focus exit hint */}
      {focus && (
        <button
          onClick={() => setFocus(false)}
          className="glass fixed right-3 top-3 z-30 rounded-full px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground"
        >
          exit focus  ⌘.
        </button>
      )}

      {/* Image editor modal */}
      {welcome && (
        <WelcomeScreen
          onClose={dismissWelcome}
          onNew={() => { setText("# Untitled\n\n"); setFilename("untitled.md"); dismissWelcome(); }}
          onLearn={() => { setLearn(true); dismissWelcome(); }}
          onOpen={() => { fileInputRef.current?.click(); dismissWelcome(); }}
          onPresent={() => { setPresentation(true); dismissWelcome(); }}
        />
      )}

      {searchOpen && (
        <SearchPanel
          text={text}
          filename={filename}
          versions={versions}
          onClose={() => setSearchOpen(false)}
          onJump={(at, len) => {
            setSearchOpen(false);
            if (mode === "read" || mode === "live") setMode("write");
            requestAnimationFrame(() => {
              const ta = editorRef.current;
              if (ta) { ta.focus(); ta.setSelectionRange(at, at + len); centreCaret(ta); }
            });
          }}
          onRestore={(v) => { restore(v); setSearchOpen(false); }}
        />
      )}

      {presentation && (
        <PresentationMode source={text} filename={filename} features={features} onClose={() => setPresentation(false)} />
      )}

      {learn && (
        <LearnMode
          onClose={() => setLearn(false)}
          onOpenGuide={openGuide}
          onInsert={(snippet) => { insertBlock(snippet); setLearn(false); flash("Inserted example"); }}
        />
      )}

      {editingImage && (
        <ImageEditor
          file={editingImage}
          onCancel={() => setEditingImage(null)}
          onConfirm={async (blob, name) => {
            setEditingImage(null);
            const f = new File([blob], name, { type: blob.type || "image/png" });
            await insertImageFile(f);
          }}
        />
      )}

      {settingsOpen && (
        <SettingsPanel
          onClose={() => setSettingsOpen(false)}
          theme={theme}
          setTheme={setTheme}
          fontSize={fontSize}
          setFontSize={setFontSize}
          serifEditor={serifEditor}
          setSerifEditor={setSerifEditor}
          focus={focus}
          setFocus={setFocus}
          features={features}
          setFeatures={setFeatures}
          liveConfig={liveConfig}
          setLiveConfig={(c) => {
            const next = typeof c === "function" ? (c as any)(liveConfig) : c;
            setLiveConfig(next);
            if (next.alwaysEditing) setLiveEditing(true);
          }}
          userName={userName}
          setUserName={setUserName}
          collabName={collab.state.me.name}
          collabEnabled={collab.state.enabled}
          collabRoom={collab.state.room ?? null}
          collabStatus={collab.state.status}
          collabPeers={collab.state.peers}
        />
      )}

      {exportOpen && (
        <ExportPanel
          onClose={() => setExportOpen(false)}
          filename={filename}
          wordCount={stats.words}
          minutes={stats.minutes}
          charCount={stats.chars}
          previewHtml={async () => inlineZettelImagesInHtml(renderHtml())}
          downloadMd={downloadMd}
          downloadHtml={downloadHtml}
          downloadPdf={downloadPdf}
          downloadPptx={downloadPptx}
          downloadBundle={downloadBundle}
          downloadTxt={downloadTxt}
          copyMarkdown={copyMarkdown}
          copyRich={copyRich}
          shareLink={shareLink}
        />
      )}

      {docPanelOpen && (
        <DocumentPanel
          onClose={() => setDocPanelOpen(false)}
          filename={filename}
          wordCount={stats.words}
          minutes={stats.minutes}
          templates={TEMPLATES}
          versions={versions}
          onNewPage={() => { snapshot("before new"); setText(""); setFilename("untitled.md"); setDocPanelOpen(false); dismissWelcome(); flash("New page"); }}
          onOpenSample={() => { snapshot("before sample"); setText(SAMPLE); setDocPanelOpen(false); flash("Sample loaded"); }}
          onOpenLearn={() => { setLearn(true); setDocPanelOpen(false); }}
          onOpenPresentation={() => { setPresentation(true); setDocPanelOpen(false); }}
          onOpenSettings={() => { setSettingsOpen(true); setDocPanelOpen(false); }}
          onOpenFile={() => { fileInputRef.current?.click(); setDocPanelOpen(false); }}
          onPickImage={() => { pickImage(); setDocPanelOpen(false); }}
          onPasteFromClipboard={async () => {
            try {
              const t = await navigator.clipboard.readText();
              if (t) { snapshot("before paste"); setText(t); flash("Pasted from clipboard"); }
            } catch { flash("Clipboard blocked"); }
            setDocPanelOpen(false);
          }}
          onOpenExport={() => { setExportOpen(true); setDocPanelOpen(false); }}
          onQuickMd={() => { downloadMd(); setDocPanelOpen(false); }}
          onQuickPdf={() => { downloadPdf(); setDocPanelOpen(false); }}
          onCopyMarkdown={() => { copyMarkdown(); setDocPanelOpen(false); }}
          onCopyRich={() => { copyRich(); setDocPanelOpen(false); }}
          onCopyShareLink={() => { shareLink(); setDocPanelOpen(false); }}
          onLoadTemplate={(t) => { snapshot("before template"); setText(t.body); setFilename(`${t.id}.md`); setDocPanelOpen(false); flash(`Loaded ${t.name}`); }}
          onRestoreVersion={(v) => { restore(v); setDocPanelOpen(false); }}
          onDeleteVersion={(id) => setVersions((p) => p.filter((x) => x.id !== id))}
          onSnapshot={() => snapshot("manual")}
          onInsertBlock={(snippet) => { insertBlock(snippet); setDocPanelOpen(false); flash("Inserted"); }}
        />
      )}
    </main>
  );
}


/* ---------- small UI helpers ---------- */

function WelcomeScreen({ onClose, onNew, onLearn, onOpen, onPresent }: { onClose: () => void; onNew: () => void; onLearn: () => void; onOpen: () => void; onPresent: () => void }) {
  const features = [
    { title: "Write", desc: "A quiet markdown page — LaTeX, tables, diagrams, runnable Python, images. Focus and typewriter modes keep the line in front of you." },
    { title: "Present", desc: "The same text becomes slides. A line of three dashes starts a new slide; speaker notes hide in comments. Fullscreen, overview, timer, PowerPoint export." },
    { title: "Yours", desc: "No account, no upload. Texts live in your browser, autosaved, with snapshots — and a share link that carries the text itself." },
    { title: "Publish", desc: "Typeset PDF with cover and page numbers, self-contained HTML, plain markdown — a real alternative to Word and PowerPoint, free for everyone." },
  ];
  return (
    <section className="fixed inset-0 z-[60] overflow-y-auto bg-background px-4 py-8">
      <div className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-6xl flex-col">
        <div className="mb-12 flex items-center justify-between">
          <div className="flex items-baseline gap-3">
            <div className="font-serif text-2xl font-semibold tracking-tight">zet-tel</div>
            <span className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">a single page</span>
          </div>
          <button onClick={onClose} className="glass rounded-full px-4 py-1.5 text-xs text-muted-foreground transition hover:text-foreground">Skip intro</button>
        </div>

        <div className="grid flex-1 items-start gap-12 md:grid-cols-[1.1fr_0.9fr]">
          <div className="zet-rise">
            <p className="mb-4 text-xs font-medium uppercase tracking-[0.2em] text-primary">Write · Present · Publish</p>
            <h1 className="font-serif text-balance text-[2.6rem] font-semibold leading-[1.04] sm:text-7xl">
              One text.<br />A document,<br /><span className="text-muted-foreground">then the slides.</span>
            </h1>
            <div className="gold-line mt-7" />
            <p className="mt-7 max-w-xl text-base leading-7 text-muted-foreground">
              zet-tel is a markdown studio in your browser: the calm of a writing app, the stage of a
              presentation tool. Write once — read it as a page, present it as slides, export it as a
              finished document. Free, no account, your words never leave your device unless you share them.
            </p>

            <div className="mt-9 flex flex-wrap gap-2">
              <button onClick={onNew} className="rounded-full bg-foreground px-6 py-3 text-sm font-medium text-background shadow-pop transition hover:opacity-90">Start writing</button>
              <button onClick={onPresent} className="glass rounded-full px-6 py-3 text-sm transition hover:text-primary">Try presentation</button>
              <button onClick={onLearn} className="glass rounded-full px-6 py-3 text-sm transition hover:text-primary">Learn markdown</button>
              <button onClick={onOpen} className="glass rounded-full px-6 py-3 text-sm transition hover:text-primary">Open file</button>
            </div>

            <div className="mt-10 grid gap-3 sm:grid-cols-2">
              {features.map((f, i) => (
                <div key={f.title} className={`zet-rise zet-rise-${i + 1} glass rounded-2xl p-4`}>
                  <div className="font-serif text-[15px] font-semibold">{f.title}</div>
                  <div className="mt-1 text-[12.5px] leading-5 text-muted-foreground">{f.desc}</div>
                </div>
              ))}
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span>Quick keys</span>
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono">⌘P</kbd><span>view</span>
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono">F5</kbd><span>present</span>
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono">⇧⌘F</kbd><span>search</span>
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono">⌘K</kbd><span>share</span>
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono">⌘.</kbd><span>focus</span>
            </div>
          </div>

          {/* The plate: one text, shown as page and slide */}
          <div className="zet-rise zet-rise-2 space-y-4">
            <div className="glass rounded-3xl p-6">
              <div className="mb-4 flex items-center justify-between text-[10.5px] uppercase tracking-[0.16em] text-muted-foreground">
                <span>The page</span><span>zettel.md</span>
              </div>
              <div className="font-serif text-[26px] font-semibold leading-tight">On quiet tools</div>
              <div className="gold-line mt-3" />
              <p className="mt-4 font-serif text-[15px] leading-6 text-foreground/85">
                A page should hold a thought the way a plate holds a photograph — nothing in front of it,
                everything in service of it. Mathematics sits in the same line as prose: $E = mc^2$.
              </p>
              <div className="mt-4 rounded-xl bg-muted/60 px-3 py-2 font-mono text-[11px] text-muted-foreground">
                ---&nbsp;&nbsp;<span className="text-primary">← this line starts a slide</span>
              </div>
            </div>
            <div className="glass rounded-3xl p-6">
              <div className="mb-4 flex items-center justify-between text-[10.5px] uppercase tracking-[0.16em] text-muted-foreground">
                <span>The slide</span><span>2 / 5</span>
              </div>
              <div className="font-serif text-[30px] font-semibold leading-tight">Less interface.<br />More page.</div>
              <div className="gold-line mt-4" />
              <p className="mt-4 text-[13px] leading-6 text-muted-foreground">
                Same words, larger stage — keyboard navigation, overview grid, speaker notes, fullscreen.
              </p>
            </div>
            <p className="px-2 text-center text-[11px] text-muted-foreground">
              Light like paper, dark like evening — follows your system, or your choice in Settings.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/* Full-text search across the current page and every local snapshot. */
function SearchPanel({ text, filename, versions, onClose, onJump, onRestore }: {
  text: string;
  filename: string;
  versions: Version[];
  onClose: () => void;
  onJump: (at: number, len: number) => void;
  onRestore: (v: Version) => void;
}) {
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const hits = useMemo(() => {
    if (query.length < 2) return { current: [] as { at: number; ctx: string }[], snaps: [] as { v: Version; count: number; ctx: string }[] };
    const find = (body: string) => {
      const out: { at: number; ctx: string }[] = [];
      const lower = body.toLowerCase();
      let i = lower.indexOf(query);
      while (i !== -1 && out.length < 30) {
        out.push({ at: i, ctx: body.slice(Math.max(0, i - 42), i + query.length + 42).replace(/\s+/g, " ") });
        i = lower.indexOf(query, i + query.length);
      }
      return out;
    };
    return {
      current: find(text),
      snaps: versions
        .map((v) => ({ v, found: find(v.text) }))
        .filter((x) => x.found.length > 0)
        .map((x) => ({ v: x.v, count: x.found.length, ctx: x.found[0].ctx })),
    };
  }, [query, text, versions]);

  return (
    <section className="fixed inset-0 z-[65] flex items-start justify-center bg-background/60 px-3 pt-[10dvh] backdrop-blur-sm" onClick={onClose}>
      <div className="glass-strong zet-rise w-full max-w-xl rounded-3xl p-4 shadow-pop" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <SearchIcon />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}
            placeholder="Search this page and all local snapshots…"
            className="min-w-0 flex-1 bg-transparent font-serif text-lg outline-none placeholder:text-muted-foreground/60"
          />
          <button onClick={onClose} className="rounded-full bg-muted px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground">Esc</button>
        </div>
        <div className="gold-line mt-3" />
        <div className="scroll-clean mt-3 max-h-[55dvh] overflow-y-auto">
          {query.length < 2 && (
            <p className="px-1 py-3 text-[12.5px] text-muted-foreground">
              Type at least two characters. Everything searched lives only in this browser — the current page ({filename}) and {versions.length} snapshot{versions.length === 1 ? "" : "s"}.
            </p>
          )}
          {query.length >= 2 && hits.current.length === 0 && hits.snaps.length === 0 && (
            <p className="px-1 py-3 text-[12.5px] text-muted-foreground">No matches in your local texts.</p>
          )}
          {hits.current.map((h, i) => (
            <button key={i} onClick={() => onJump(h.at, query.length)} className="block w-full rounded-xl px-3 py-2 text-left transition hover:bg-muted/70">
              <span className="text-[10px] uppercase tracking-wider text-primary">{filename} · jump</span>
              <span className="block truncate font-serif text-[14px] text-foreground/90">…{h.ctx}…</span>
            </button>
          ))}
          {hits.snaps.map(({ v, count, ctx }) => (
            <button key={v.id} onClick={() => onRestore(v)} className="block w-full rounded-xl px-3 py-2 text-left transition hover:bg-muted/70">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Snapshot · {new Date(v.at).toLocaleString()} · {count} match{count === 1 ? "" : "es"} · restore
              </span>
              <span className="block truncate font-serif text-[14px] text-foreground/90">…{ctx}…</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function IconBtn({ children, onClick, label, className = "" }: { children: React.ReactNode; onClick: () => void; label: string; className?: string }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground ${className || "flex"}`}
    >
      {children}
    </button>
  );
}

function Popover({ children, onClose, alignRight, wide }: { children: React.ReactNode; onClose: () => void; alignRight?: boolean; wide?: boolean }) {
  useEffect(() => {
    const h = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest("[data-pop]") && !t.closest("button")) onClose();
    };
    window.addEventListener("mousedown", h);
    return () => window.removeEventListener("mousedown", h);
  }, [onClose]);
  return (
    <div className="mx-auto w-full max-w-[1100px] px-2 sm:px-0">
      <div
        data-pop
        className={`glass-strong absolute mt-1.5 ${alignRight ? "right-2 sm:right-3" : "left-2 sm:left-3"} ${wide ? "w-[300px]" : "w-[220px]"} overflow-hidden rounded-2xl p-1 text-[13px] shadow-pop`}
      >
        {children}
      </div>
    </div>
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

function TB({ children, onClick, title }: { children: React.ReactNode; onClick: () => void; title: string }) {
  return (
    <button
      onMouseDown={(e) => { e.preventDefault(); onClick(); }}
      title={title}
      className="inline-flex h-7 min-w-[28px] items-center justify-center rounded-md px-1.5 text-foreground/80 hover:bg-background hover:text-foreground"
    >
      {children}
    </button>
  );
}
function TBSep() { return <span className="mx-0.5 h-5 w-px self-center bg-border" />; }


function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5">
      <span className="text-[12px] text-foreground/80">{label}</span>
      <div className="flex-1 max-w-[60%]">{children}</div>
    </div>
  );
}

function Segmented({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <div className="flex items-center gap-0.5 rounded-full bg-muted/60 p-0.5 text-[11px]">
      {options.map(([v, label]) => (
        <button
          key={v}
          onMouseDown={(e) => { e.preventDefault(); onChange(v); }}
          className={`flex-1 rounded-full px-2 py-0.5 transition ${value === v ? "bg-background text-foreground shadow-soft" : "text-muted-foreground hover:text-foreground"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onMouseDown={(e) => { e.preventDefault(); onChange(!on); }}
      className={`relative h-5 w-9 rounded-full transition ${on ? "bg-foreground" : "bg-muted"}`}
    >
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-background shadow transition ${on ? "left-[18px]" : "left-0.5"}`} />
    </button>
  );
}

function KBLine({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span>{children}</span>
      <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground/80">{k}</kbd>
    </div>
  );
}

/* ---------- icons ---------- */

function SearchIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>; }
function TypewriterIcon({ active }: { active?: boolean }) { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={active ? "text-primary" : ""}><path d="M4 6h16M4 12h10M4 18h13"/></svg>; }
function ShareIcon() { return <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>; }
function ClockIcon() { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>; }
function GearIcon() { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>; }
function DotsIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg>; }
function PresentIcon() { return <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 16v4"/><path d="m8 20 4-4 4 4"/></svg>; }
function EyeIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>; }
function PencilIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>; }

function timeAgo(ts: number) {
  const s = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  return `${h}h ago`;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
