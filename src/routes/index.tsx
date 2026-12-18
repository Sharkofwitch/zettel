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
import { prerenderMermaid } from "@/components/Mermaid";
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
  const [menu, setMenu] = useState<null | "more" | "versions" | "share" | "insert">(null);
  const [saved, setSaved] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [features, setFeatures] = useState<MdFeatures>(DEFAULT_FEATURES);
  const [userName, setUserName] = useState<string>("");
  const [editingImage, setEditingImage] = useState<File | null>(null);
  const [showToolbar, setShowToolbar] = useState(true);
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
  const backdropRef = useRef<HTMLDivElement>(null);
  const syncBackdrop = (ta: HTMLTextAreaElement) => {
    const b = backdropRef.current;
    if (b) b.scrollTop = ta.scrollTop;
  };
  // Split panes move together, proportionally, one scrollbar (source).
  const syncingScroll = useRef(false);
  const syncSplit = (from: HTMLElement, to: HTMLElement | null) => {
    if (!to || syncingScroll.current) return;
    const fromMax = from.scrollHeight - from.clientHeight;
    const toMax = to.scrollHeight - to.clientHeight;
    if (fromMax <= 0 || toMax <= 0) return;
    syncingScroll.current = true;
    to.scrollTop = (from.scrollTop / fromMax) * toMax;
    requestAnimationFrame(() => { syncingScroll.current = false; });
  };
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
  /* Diagrams render asynchronously in the app; static markup has no
     effects, so warm the diagram cache first or the export preview
     (and HTML/PDF) would contain empty diagram plates. */
  const renderHtml = async () => {
    if (features.mermaid) await prerenderMermaid(text);
    return renderToStaticMarkup(<MarkdownPreview source={text} features={features} />);
  };

  const EXPORT_HEAD = `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.10/dist/katex.min.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/highlight.js@11.10.0/styles/github.min.css">`;

  const downloadHtml = async (opts: { selfContained: boolean; theme: "light" | "dark" } = { selfContained: true, theme: "light" }) => {
    let body = await renderHtml();
    if (opts.selfContained) body = await inlineZettelImagesInHtml(body);
    const dark = opts.theme === "dark";
    const colors = dark
      ? "background:#171410;color:#f0e8d8"
      : "background:#f7f2e9;color:#2b2620";
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(filename)}</title>
${EXPORT_HEAD}
<style>body{max-width:760px;margin:48px auto;padding:0 20px;${colors};font-family:Newsreader,Georgia,serif;line-height:1.7}h1,h2,h3{font-family:Georgia,serif}pre{background:${dark ? "#262019" : "#f5eddc"};color:${dark ? "#f0e8d8" : "#2b2620"};border:1px solid rgba(176,141,79,.35);padding:14px;border-radius:12px;overflow-x:auto;font-size:13px}code{font-family:JetBrains Mono,ui-monospace,monospace}:not(pre)>code{background:${dark ? "#2b241b" : "#efe7d8"};padding:.1em .35em;border-radius:4px;font-size:.9em}blockquote{border-left:3px solid #b08d4f;padding:.2em 1em;background:${dark ? "#262019" : "#f5eddc"};border-radius:0 12px 12px 0;color:${dark ? "#d8cbb2" : "#4a4033"};font-style:italic}.edgeLabel rect{fill:${dark ? "#262019" : "#f5eddc"}}.edgeLabel foreignObject div{background:${dark ? "#262019" : "#f5eddc"} !important;color:${dark ? "#f0e8d8" : "#2b2620"} !important}.not-prose>div:first-child{display:none}.not-prose{background:transparent;border:none;box-shadow:none;padding:0;margin:1.2em 0;color:inherit}pre{margin:0;white-space:pre-wrap;overflow-wrap:break-word}pre code{display:block;white-space:pre-wrap;overflow-wrap:break-word}img,svg{max-width:100%;height:auto;border-radius:10px}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid rgba(176,141,79,.4);padding:6px 10px;text-align:left}</style>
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
      const body = await inlineZettelImagesInHtml(await renderHtml());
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
    const body = await inlineZettelImagesInHtml(await renderHtml());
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
  :not(pre) > code { font-family: 'JetBrains Mono', ui-monospace, monospace; background: #efe7d8; padding: .08em .35em; border-radius: 4px; font-size: .88em; white-space: nowrap; }
  pre { background: #f5eddc; color: #2b2620; padding: 14px 16px; border-radius: 10px; overflow: hidden; white-space: pre-wrap; word-break: break-word; font-size: 9.2pt; line-height: 1.55; border: 1px solid #ececec; }
  pre code { background: transparent !important; padding: 0; color: inherit; font-size: inherit; font-family: 'JetBrains Mono', ui-monospace, monospace; display: block; white-space: pre-wrap; overflow-wrap: break-word; }
  img, svg { max-width: 100%; height: auto; display: block; margin: 1em auto; }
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
    setMenu(null);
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
  const overlayOpen = (menu !== null && menu !== "insert") || settingsOpen || exportOpen || searchOpen || docPanelOpen || learn;

  useEffect(() => {
    if (settingsOpen || exportOpen || searchOpen || docPanelOpen || learn) setMenu(null);
  }, [settingsOpen, exportOpen, searchOpen, docPanelOpen, learn]);

  // The product page replaces every overlay; returning from it must
  // land on a clean, undimmed page.
  useEffect(() => {
    if (welcome) setMenu(null);
  }, [welcome]);

  // One overlay model: Escape closes the open menu, always.
  useEffect(() => {
    if (!menu) return;
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [menu]);

  return (
    <main
      className="h-[100dvh] overflow-hidden"
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files?.[0]; if (f) openFile(f); }}
    >
      {/* Header — floating glass pill */}
      {!focus && (
        // Opaque gradient behind the floating pill: scrolled text
        // must not ghost through the gaps around the chrome.
        <header className="fixed inset-x-0 top-0 z-30 bg-gradient-to-b from-background via-background/95 to-transparent px-2 pb-2 pt-2 sm:pt-3">
          {(menu === "share" || menu === "more" || menu === "versions") && (
            <div className="scrim fixed inset-0 -z-10" onMouseDown={() => setMenu(null)} aria-hidden="true" />
          )}
          <div className="sheet mx-auto w-full max-w-[1100px] rounded-[28px] border border-border px-1.5 py-1.5">
          <div className="flex h-9 items-center gap-1.5 pl-2.5 sm:gap-2 sm:pl-3.5">
            <button
              onClick={() => { setWelcome(true); setMenu(null); }}
              className="shrink-0 font-serif text-[17px] font-semibold tracking-tight transition hover:text-primary"
              title="zet-tel product page"
            >
              zet-tel
            </button>
            <input
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              spellCheck={false}
              aria-label="Document name"
              className="block w-16 min-w-0 truncate bg-transparent text-[12.5px] text-muted-foreground outline-none transition placeholder:text-muted-foreground/60 focus:text-foreground min-[430px]:w-24 sm:hidden lg:block lg:w-32"
              placeholder="untitled.md"
            />

            <div className="mx-auto hidden items-center gap-0.5 rounded-full bg-muted/60 p-0.5 text-[11.5px] sm:flex">
              {(["write", "split", "read", "live"] as Mode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`rounded-full px-3 py-1 capitalize transition ${
                    mode === m ? "bg-background text-foreground shadow-soft" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {collab.state.enabled && (
              <span
                className="hidden items-center gap-1.5 text-[11px] font-medium text-primary md:inline-flex"
                title={`Cloud room: ${collab.state.room} · ${collab.state.status}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${collab.state.status === "connected" ? "bg-primary" : "bg-amber-500 animate-pulse"}`} />
                {collab.state.peers}
              </span>
            )}

            <span className="ml-auto shrink-0 text-[10.5px] tabular-nums text-muted-foreground">
              {stats.words} words · {stats.minutes} min
            </span>
            <button
              onClick={() => setPresentation(true)}
              title="Present as slides (F5)"
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium text-foreground/85 transition hover:bg-muted"
            >
              <PresentIcon /> Present
            </button>
            <IconBtn label="More — document, share, view, app" onClick={() => setMenu(menu === "more" ? null : "more")}><DotsIcon /></IconBtn>

            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.markdown,.txt,.json,.html,.htm,.pdf,image/*,application/pdf,text/markdown,text/plain"
              hidden
              onChange={(e) => { const f = e.target.files?.[0]; if (f) openFile(f); e.currentTarget.value = ""; }}
            />
          </div>

          {/* Mobile mode tabs — second row of the same bar. Always
              mounted: unmounting it while a menu is open shrank the
              chrome and made the page jump. */}
          <div className="flex justify-center pb-0.5 pt-1 sm:hidden">
            <div className="flex items-center gap-0.5 rounded-full bg-muted/60 p-0.5 text-[11.5px]">
              {(["write", "split", "read", "live"] as Mode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`rounded-full px-3.5 py-1 capitalize transition ${
                    mode === m ? "bg-background text-foreground shadow-soft" : "text-muted-foreground"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          </div>

          {/* Dropdowns */}


          {menu === "share" && (
            <Popover onClose={() => setMenu(null)} alignRight wide>
              <MenuGroup>Share & export</MenuGroup>
              <MenuItem onClick={startCollaboration}>{collab.state.enabled ? "Copy room link" : "Start room"}</MenuItem>
              <MenuItem onClick={() => { shareLink(); setMenu(null); }} hint="⌘K">Copy read-only link</MenuItem>
              <MenuItem onClick={() => { copyMarkdown(); setMenu(null); }}>Copy markdown</MenuItem>
              {collab.state.enabled && (
                <>
                  <Sep />
                  <MenuItem onClick={() => { const room = collab.state.room; collab.stop(); setTimeout(() => collab.start(room ?? undefined), 120); setMenu(null); flash("Reconnecting…"); }}>Reconnect room</MenuItem>
                  <MenuItem onClick={() => { collab.stop(); setMenu(null); flash("Collaboration ended"); }}>End room</MenuItem>
                </>
              )}
            </Popover>
          )}

          {menu === "more" && (
            <Popover onClose={() => setMenu(null)} alignRight wide tall>
              <div className="px-2.5 pb-0.5 pt-1">
                <input
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                  spellCheck={false}
                  aria-label="Document name"
                  className="w-full truncate bg-transparent font-serif text-[15px] font-semibold outline-none placeholder:text-muted-foreground/60"
                  placeholder="untitled.md"
                />
                <div className="mt-0.5 text-[11px] text-muted-foreground">
                  {hydrated && saved ? `Saved ${timeAgo(saved)} · on this device` : "Autosaves on this device"}
                </div>
              </div>
              <Sep />
              <MenuGroup>Document</MenuGroup>
              <MenuItem onClick={() => { snapshot("before new"); setText(""); setFilename("untitled.md"); setMenu(null); flash("New page"); }}>New page</MenuItem>
              <MenuItem onClick={() => { fileInputRef.current?.click(); setMenu(null); }}>Open file…</MenuItem>
              <MenuItem onClick={() => { setDocPanelOpen(true); setMenu(null); }}>Templates & history…</MenuItem>
              <MenuItem onClick={() => { snapshot("manual"); setMenu(null); }} hint="⇧⌘S">Snapshot now</MenuItem>
              <MenuItem onClick={() => setMenu("versions")} hint={versions.length ? String(versions.length) : undefined}>History…</MenuItem>
              <Sep />
              <MenuGroup>Share & export</MenuGroup>
              <MenuItem onClick={startCollaboration}>{collab.state.enabled ? "Copy room link" : "Start room"}</MenuItem>
              <MenuItem onClick={() => { shareLink(); setMenu(null); }} hint="⌘K">Copy read-only link</MenuItem>
              <MenuItem onClick={() => { copyMarkdown(); setMenu(null); }}>Copy markdown</MenuItem>
              <MenuItem onClick={() => { setExportOpen(true); setMenu(null); }}>Export…</MenuItem>
              <Sep />
              <MenuGroup>View</MenuGroup>
              <MenuItem onClick={() => { setSearchOpen(true); setMenu(null); }} hint="⇧⌘F">Search all local texts…</MenuItem>
              <MenuItem onClick={() => { setTypewriter((v) => !v); setMenu(null); flash(typewriter ? "Typewriter off" : "Typewriter on — caret stays centred"); }} hint={typewriter ? "on" : "off"}>Typewriter</MenuItem>
              <MenuItem onClick={() => { setFocus(true); setMenu(null); }} hint="⌘.">Focus</MenuItem>
              <MenuItem onClick={() => { setShowToolbar((v) => !v); setMenu(null); }} hint={showToolbar ? "on" : "off"}>Format bar</MenuItem>
              <Sep />
              <MenuGroup>App</MenuGroup>
              <MenuItem onClick={() => { setLearn(true); setMenu(null); }}>Learn markdown…</MenuItem>
              <MenuItem onClick={() => { setSettingsOpen(true); setMenu(null); }}>Settings…</MenuItem>
              <MenuItem onClick={() => { setWelcome(true); setMenu(null); }}>Product page…</MenuItem>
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
      <section className={`mx-auto w-full px-3 sm:px-5 ${focus ? "pt-6" : "pt-[7.5rem] sm:pt-20"} pb-20 max-w-[1100px]`}>
        <div className={`grid gap-4 ${showSplit ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-[180px_minmax(0,1fr)_minmax(0,1fr)]" : "grid-cols-1 lg:grid-cols-[210px_minmax(0,720px)] lg:justify-center"}`}>
          {!focus && (
            <OutlineRail text={text} filename={filename} onJump={(at) => {
              if (mode === "read" || mode === "live") setMode("write");
              requestAnimationFrame(() => {
                const ta = editorRef.current;
                if (ta) { ta.focus(); ta.setSelectionRange(at, at); centreCaret(ta); }
              });
            }} />
          )}
          {mode === "live" && (
            <div className="relative">
              <div className="pointer-events-none mb-3 flex h-7 items-center">
                <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-[10.5px] font-medium uppercase leading-none tracking-[0.14em] text-foreground/80 shadow-soft">
                  <span className={`h-2 w-2 rounded-full ${liveEditing ? "bg-primary" : "bg-muted-foreground/60"}`} />
                  {liveEditing ? "Live · editing — click away to preview" : "Live · tap the page to edit"}
                </span>
              </div>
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
                  className="scroll-clean h-[calc(100dvh-15.75rem)] sm:h-[calc(100dvh-13.25rem)] w-full resize-none bg-transparent px-1 pt-1 leading-[1.7] text-foreground/90 outline-none placeholder:text-muted-foreground/60"
                />
              ) : (
                <div
                  onClick={() => setLiveEditing(true)}
                  className="zet-noscroll h-[calc(100dvh-15.75rem)] sm:h-[calc(100dvh-13.25rem)] cursor-text overflow-y-auto bg-background px-1 pb-10 pt-7 text-foreground"
                  role="textbox"
                  aria-label="Tap to edit"
                >
                  <div aria-hidden="true" className="pointer-events-none sticky top-0 z-10 -mt-7 h-4 bg-gradient-to-b from-background to-transparent" />
                  {text.trim() ? (
                    <MarkdownPreview source={text} features={features} />
                  ) : (
                    <p className="pt-12 text-center text-muted-foreground/70">Tap to start writing…</p>
                  )}
                </div>
              )}
            </div>
          )}

          {(mode === "write" || mode === "split") && (
            <div className="relative">
              <SourceBackdrop
                text={text}
                fontSize={fontSize}
                serif={serifEditor}
                typewriter={typewriter}
                scrollRef={backdropRef}
                split={showSplit}
              />
              <textarea
                ref={editorRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={onKey}
                onPaste={onPaste}
                onScroll={(e) => { syncBackdrop(e.currentTarget); if (showSplit) syncSplit(e.currentTarget, previewRef.current); }}
                onSelect={(e) => { collab.updateSelection(e.currentTarget.selectionStart, e.currentTarget.selectionEnd); centreCaret(e.currentTarget); }}
                onKeyUp={(e) => { collab.updateSelection(e.currentTarget.selectionStart, e.currentTarget.selectionEnd); centreCaret(e.currentTarget); }}
                onClick={(e) => { collab.updateSelection(e.currentTarget.selectionStart, e.currentTarget.selectionEnd); centreCaret(e.currentTarget); }}
                spellCheck={false}
                placeholder="Begin your zettel…"
                style={{ fontSize: `${fontSize}px`, fontFamily: serifEditor ? "var(--font-serif)" : "var(--font-mono)", paddingTop: typewriter ? "38vh" : undefined, paddingBottom: typewriter ? "38vh" : undefined }}
                className={`zet-source scroll-clean relative w-full resize-none bg-transparent px-1 leading-[1.7] outline-none placeholder:text-muted-foreground/60 ${showSplit ? "h-[34dvh] md:h-[calc(100dvh-11.5rem)]" : "h-[calc(100dvh-14rem)] sm:h-[calc(100dvh-11.5rem)]"}`}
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
            <div
              ref={showSplit ? previewRef : undefined}
              onScroll={showSplit ? (e) => syncSplit(e.currentTarget, editorRef.current) : undefined}
              className={`zet-noscroll overflow-y-auto bg-background px-1 pb-10 text-foreground ${showSplit ? "h-[34dvh] border-t border-border pt-7 md:h-[calc(100dvh-11.5rem)] md:border-l md:border-t-0 md:pl-5" : "h-[calc(100dvh-14rem)] pt-7 sm:h-[calc(100dvh-11.5rem)] [&_.prose-zet]:text-[19px] [&_.prose-zet]:leading-[1.8]"}`}
            >
              <div aria-hidden="true" className="pointer-events-none sticky top-0 z-10 -mt-7 h-4 bg-gradient-to-b from-background to-transparent" />
              <MarkdownPreview source={text} features={features} />
            </div>
          )}
        </div>

      </section>

      {/* Format dock — the few marks writing needs, floating in glass.
          Everything else lives behind Insert. */}
      {menu === "insert" && (
        <div className="scrim fixed inset-0 z-20" onMouseDown={() => setMenu(null)} aria-hidden="true" />
      )}
      {!focus && !overlayOpen && showToolbar && (mode === "write" || mode === "split") && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center bg-gradient-to-t from-background via-background/95 to-transparent px-2 pb-3 pt-4">
          <div className="sheet relative flex items-center gap-0.5 rounded-full border border-border px-1.5 py-1 text-[12.5px]">
            <TB title="Heading" onClick={() => linePrefix("## ")}>H</TB>
            <TB title="Bold ⌘B" onClick={() => wrap("**")}><b>B</b></TB>
            <TB title="Italic ⌘I" onClick={() => wrap("*")}><i>I</i></TB>
            <TBSep />
            <TB title="Bulleted list" onClick={() => linePrefix("- ")}>•</TB>
            <TB title="Quote" onClick={() => linePrefix("> ")}>“”</TB>
            <TB title="Link" onClick={insertLink}>Link</TB>
            <TBSep />
            <TB title="Slide break — a new slide in Present mode" onClick={() => insertBlock("---")}>Slide</TB>
            <button
              onMouseDown={(e) => { e.preventDefault(); setMenu(menu === "insert" ? null : "insert"); }}
              title="Insert table, image, code, math…"
              className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 transition ${menu === "insert" ? "bg-muted text-foreground" : "text-foreground/80 hover:bg-muted hover:text-foreground"}`}
            >
              Insert <span className="text-[9px] text-muted-foreground">▾</span>
            </button>
            {menu === "insert" && (
              <div data-pop className="sheet zet-pop absolute bottom-full right-0 mb-2 w-[230px] rounded-3xl p-1.5 text-[13px] shadow-pop">
                <MenuItem onClick={() => { linePrefix((i) => `${i + 1}. `); setMenu(null); }}>Numbered list</MenuItem>
                <MenuItem onClick={() => { linePrefix("- [ ] "); setMenu(null); }}>Task list</MenuItem>
                <MenuItem onClick={() => { pickImage(); setMenu(null); }} hint="edit · paste · drop">Image</MenuItem>
                <MenuItem onClick={() => { insertBlock("| col 1 | col 2 | col 3 |\n|---|---|---|\n|   |   |   |"); setMenu(null); }}>Table</MenuItem>
                <Sep />
                <MenuItem onClick={() => { insertBlock("$$\n\n$$"); setMenu(null); }} hint="LaTeX">Math block</MenuItem>
                <MenuItem onClick={() => { insertBlock("```ts\n\n```"); setMenu(null); }}>Code block</MenuItem>
                <MenuItem onClick={() => { insertBlock("```python\nprint('hello')\n```"); setMenu(null); }} hint="runnable">Python</MenuItem>
                <MenuItem onClick={() => { insertBlock("```mermaid\nflowchart LR\n  A --> B\n```"); setMenu(null); }}>Diagram</MenuItem>
                <Sep />
                <MenuItem onClick={() => { wrap("~~"); setMenu(null); }}>Strikethrough</MenuItem>
                <MenuItem onClick={() => { wrap("`"); setMenu(null); }}>Inline code</MenuItem>
                <MenuItem onClick={() => { insertBlock("<details>\n  <summary>Summary</summary>\n\n  Hidden content.\n\n</details>"); setMenu(null); }}>Collapsible</MenuItem>
              </div>
            )}
          </div>
        </div>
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
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center">
          <div className="glass-strong rounded-full px-4 py-1.5 text-[12px] text-foreground shadow-pop">{toast}</div>
        </div>
      )}

      {/* Focus exit hint */}
      {focus && (
        <button
          onClick={() => setFocus(false)}
          className="sheet fixed right-3 top-3 z-30 rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground"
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
          previewHtml={async () => inlineZettelImagesInHtml(await renderHtml())}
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

/* Product page — the first visit. Visual first, in the spirit of the
   szark.org About page: large serif, gold line, plates that move with
   scroll (parallax, gentle zoom, horizontal drift), almost no prose.
   The product itself is the picture: editor and slide drawn in CSS. */
function WelcomeScreen({ onClose, onNew, onLearn, onOpen, onPresent }: { onClose: () => void; onNew: () => void; onLearn: () => void; onOpen: () => void; onPresent: () => void }) {
  const scroller = useRef<HTMLElement>(null);
  const [y, setY] = useState(0);
  const [still, setStill] = useState(false);

  useEffect(() => {
    setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const root = scroller.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) e.target.classList.add("zet-in"); }),
      { root, threshold: 0.04, rootMargin: "0px 0px -6% 0px" },
    );
    root.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));
    const fallback = window.setTimeout(
      () => root.querySelectorAll("[data-reveal]").forEach((el) => el.classList.add("zet-in")),
      2600,
    );
    return () => { io.disconnect(); window.clearTimeout(fallback); };
  }, []);

  const onScroll = () => {
    const el = scroller.current;
    if (!el || still) return;
    requestAnimationFrame(() => setY(el.scrollTop));
  };
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const heroP = clamp01(y / 560);            // hero plate zoom + lift
  const slideP = clamp01((y - 520) / 640);   // slide plate drifts in
  const stripP = clamp01((y - 1500) / 900);  // capability strip slides sideways

  return (
    <section ref={scroller} onScroll={onScroll} className="zet-noscroll fixed inset-0 z-[60] overflow-y-auto bg-background">
      {/* Floating glass nav */}
      <div className="pointer-events-none sticky top-0 z-20 bg-gradient-to-b from-background via-background/95 to-transparent px-3 pb-2 pt-3">
        <div className="sheet pointer-events-auto mx-auto flex h-12 max-w-5xl items-center gap-3 rounded-full border border-border py-1.5 pl-5 pr-1.5">
          <span className="font-serif text-[17px] font-semibold tracking-tight">zet-tel</span>
          <span className="hidden text-[10px] uppercase tracking-[0.18em] text-muted-foreground sm:inline">a single page</span>
          <button onClick={onClose} className="ml-auto rounded-full px-3 py-1.5 text-xs font-medium text-foreground/85 transition hover:bg-muted">Open the editor</button>
        </div>
      </div>

      {/* Hero — one text */}
      <div className="mx-auto max-w-5xl px-5 pb-10 pt-16 text-center sm:pt-24">
        <p className="zet-rise text-[11px] font-medium uppercase tracking-[0.24em] text-primary">Write · Present · Publish</p>
        <h1
          className="zet-rise zet-rise-1 mt-5 font-serif text-[3.4rem] font-semibold leading-[1.0] tracking-tight sm:text-[6.5rem]"
          style={still ? undefined : { transform: `translateY(${y * 0.12}px)`, opacity: 1 - heroP * 0.55 }}
        >
          One text.
        </h1>
        <p className="zet-rise zet-rise-2 mx-auto mt-6 max-w-md text-balance text-[15px] leading-6 text-muted-foreground">
          A calm notes app with a serious writing surface. A document, then the slides — free in your browser, no account.
        </p>
        <div className="zet-rise zet-rise-3 mt-8 flex flex-wrap justify-center gap-2">
          <button onClick={onNew} className="rounded-full bg-foreground px-7 py-3 text-sm font-medium text-background shadow-pop transition hover:opacity-90">Start writing</button>
          <button onClick={onPresent} className="rounded-full px-4 py-3 text-sm font-medium text-muted-foreground transition hover:text-foreground">See it present</button>
        </div>
      </div>

      {/* The editor, as a plate — scroll zooms it in */}
      <div className="mx-auto max-w-5xl px-5" style={still ? undefined : { transform: `translateY(${-heroP * 26}px) scale(${0.94 + heroP * 0.06})` }}>
        <EditorPlate />
      </div>

      {/* Then the slides */}
      <div className="mx-auto max-w-5xl px-5 pb-6 pt-24 text-center sm:pt-32">
        <h2 data-reveal className="zet-reveal font-serif text-[2.6rem] font-semibold leading-[1.05] tracking-tight sm:text-6xl">
          Then the slides.
        </h2>
        <div data-reveal className="zet-reveal gold-line mx-auto mt-6" />
        <p data-reveal className="zet-reveal mx-auto mt-6 max-w-md text-balance text-[15px] leading-6 text-muted-foreground">
          One line of three dashes starts a new slide. Nothing to convert, nothing to rebuild.
        </p>
      </div>
      <div
        className="mx-auto max-w-5xl px-5"
        style={still ? undefined : { transform: `translateX(${(1 - slideP) * 56}px) translateY(${(1 - slideP) * 30}px)`, opacity: 0.55 + slideP * 0.45 }}
      >
        <SlidePlate />
      </div>

      {/* Three steps, shown not told */}
      <div className="mx-auto max-w-5xl px-5 pt-24 sm:pt-32">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { n: "1", t: "Write", d: "Plain markdown on a quiet page.", visual: <MiniLines /> },
            { n: "2", t: "Present", d: "Press Present. The page is the deck.", visual: <MiniSlide /> },
            { n: "3", t: "Share", d: "A link that carries the text itself.", visual: <MiniLink /> },
          ].map((step) => (
            <div key={step.n} data-reveal className="zet-reveal sheet rounded-[28px] border border-border p-6">
              <div className="flex h-24 items-center justify-center">{step.visual}</div>
              <div className="mt-5 flex items-baseline gap-2.5">
                <span className="font-serif text-lg font-semibold text-primary">{step.n}</span>
                <span className="font-serif text-xl font-semibold">{step.t}</span>
              </div>
              <p className="mt-1.5 text-[13.5px] leading-5 text-muted-foreground">{step.d}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Five minutes — the whole language on one plate */}
      <div className="mx-auto max-w-5xl px-5 pt-24 sm:pt-32">
        <h2 data-reveal className="zet-reveal text-center font-serif text-[2.2rem] font-semibold tracking-tight sm:text-5xl">Five minutes. That is the manual.</h2>
        <div data-reveal className="zet-reveal sheet mx-auto mt-10 max-w-2xl rounded-[28px] border border-border px-7 py-4 sm:px-10">
          {[
            { src: "# A heading", out: <span className="font-serif text-[22px] font-semibold">A heading</span> },
            { src: "**bold**, *quiet*", out: <span className="font-serif text-[17px]"><b>bold</b>, <i>quiet</i></span> },
            { src: "- a list", out: <span className="font-serif text-[17px]">•&nbsp; a list</span> },
            { src: "$E = mc^2$", out: <span className="font-serif text-[17px] italic">E = mc²</span> },
            { src: "---", out: <span className="text-[12px] font-medium uppercase tracking-[0.14em] text-primary">new slide</span> },
          ].map((row, i) => (
            <div key={row.src} className={`flex items-center gap-4 py-3.5 ${i > 0 ? "border-t border-border/60" : ""}`}>
              <code className="w-32 shrink-0 overflow-hidden text-ellipsis whitespace-nowrap font-mono text-[12.5px] text-muted-foreground sm:w-44 sm:text-[13px]">{row.src}</code>
              <span className="text-primary">→</span>
              <span>{row.out}</span>
            </div>
          ))}
        </div>
        <p data-reveal className="zet-reveal mt-6 text-center text-[13px] text-muted-foreground">
          Tables, diagrams, code and runnable Python are there when you want them —{" "}
          <button onClick={onLearn} className="font-medium text-primary underline-offset-4 hover:underline">learn markdown in the app</button>.
        </p>
      </div>

      {/* Capabilities — a static grid, nothing cut off */}
      <div className="mx-auto max-w-5xl px-5 pt-24 sm:pt-32">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { t: "Math", d: "LaTeX inline and displayed, set like print.", v: <span className="font-serif text-3xl italic">∫ e<sup>−x²</sup> dx = √π</span> },
            { t: "Diagrams", d: "Flowcharts from a few lines of text.", v: <span className="flex items-center gap-2 text-[12px]"><span className="rounded-lg bg-muted px-2.5 py-1.5">Write</span><span className="text-primary">→</span><span className="rounded-lg bg-muted px-2.5 py-1.5">Slides</span></span> },
            { t: "Code", d: "Highlighted, copyable, one warm plate.", v: <code className="whitespace-nowrap font-mono text-[13px]">const page = one(text)</code> },
            { t: "Python", d: "Runnable in the browser, output inline.", v: <code className="whitespace-nowrap font-mono text-[13px]">print("hello") <span className="text-primary">▶ runs</span></code> },
            { t: "Tables", d: "Plain pipes become a set table.", v: <span className="grid grid-cols-3 gap-px overflow-hidden rounded-lg bg-border text-center text-[11px]">{["a", "b", "c", "1", "2", "3"].map((c) => <span key={c} className="bg-surface px-3 py-1.5">{c}</span>)}</span> },
            { t: "Publish", d: "The same text, every format you need.", v: <span className="flex gap-1.5 text-[11px] font-medium">{["PDF", "HTML", "PPTX", "MD"].map((f) => <span key={f} className="rounded-full bg-muted px-2.5 py-1">{f}</span>)}</span> },
          ].map((card) => (
            <div key={card.t} data-reveal className="zet-reveal sheet flex flex-col gap-3 rounded-[28px] border border-border p-6">
              <span className="text-[10.5px] font-medium uppercase tracking-[0.18em] text-muted-foreground">{card.t}</span>
              <div className="flex min-h-12 items-center">{card.v}</div>
              <p className="text-[13px] leading-5 text-muted-foreground">{card.d}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Close */}
      <div className="mx-auto max-w-5xl px-5 pb-24 pt-24 text-center sm:pt-32">
        <h2 data-reveal className="zet-reveal font-serif text-[2.6rem] font-semibold leading-[1.05] tracking-tight sm:text-6xl">
          Less interface.<br /><span className="text-muted-foreground">More page.</span>
        </h2>
        <div data-reveal className="zet-reveal mt-10 flex flex-wrap justify-center gap-2">
          <button onClick={onNew} className="rounded-full bg-foreground px-7 py-3 text-sm font-medium text-background shadow-pop transition hover:opacity-90">Start writing</button>
          <button onClick={onOpen} className="rounded-full px-4 py-3 text-sm font-medium text-muted-foreground transition hover:text-foreground">Open a file</button>
        </div>
        <p className="mt-10 text-[11.5px] text-muted-foreground">Light like paper, dark like evening. Autosaved on this device, always.</p>
      </div>
    </section>
  );
}

/* The editor drawn as it looks: source left, page right, glass chrome. */
function EditorPlate() {
  return (
    <div className="sheet overflow-hidden rounded-[28px] border border-border shadow-pop">
      <div className="flex items-center gap-2 px-4 py-3 sm:px-5">
        <span className="font-serif text-[15px] font-semibold">zet-tel</span>
        <span className="hidden text-[11.5px] text-muted-foreground sm:inline">on-quiet-tools.md</span>
        <span className="mx-auto hidden items-center gap-0.5 rounded-full bg-muted/60 p-0.5 text-[10.5px] sm:flex">
          {["Write", "Split", "Read", "Live"].map((m) => (
            <span key={m} className={`rounded-full px-2.5 py-0.5 ${m === "Split" ? "bg-background shadow-soft" : "text-muted-foreground"}`}>{m}</span>
          ))}
        </span>
        <span className="ml-auto hidden text-[10.5px] tabular-nums text-muted-foreground md:inline">42 words · 1 min</span>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium text-foreground/85 md:ml-0"><PresentIcon /> Present</span>
        <span className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground">•••</span>
      </div>
      <div className="grid border-t border-border/60 md:grid-cols-2">
        <div className="px-6 py-7 font-mono text-[12.5px] leading-6 text-muted-foreground sm:px-8">
          <div><span className="text-primary">#</span> <span className="text-foreground">On quiet tools</span></div>
          <div className="mt-3">A page should hold a thought the</div>
          <div>way a plate holds a photograph —</div>
          <div>nothing in front of it.</div>
          <div className="mt-3">Math sits in the same line:</div>
          <div><span className="mr-1.5 text-primary">$E = mc^2$</span>and code<span className="ml-1.5 text-primary">`x = 42`</span>.</div>
          <div className="mt-4 text-primary">---</div>
          <div className="mt-3"><span className="text-primary">##</span> <span className="text-foreground">Less interface.</span></div>
          <div>More page.<span className="zet-caret ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 bg-primary" /></div>
        </div>
        <div className="border-t border-border/60 px-6 py-7 sm:px-8 md:border-l md:border-t-0">
          <div className="font-serif text-[30px] font-semibold leading-tight">On quiet tools</div>
          <p className="mt-4 font-serif text-[15.5px] leading-7 text-foreground/85">
            A page should hold a thought the way a plate holds a photograph — nothing in front of it,
            everything in service of it.
          </p>
          <p className="mt-3 font-serif text-[15.5px] leading-7 text-foreground/85">
            Math sits in the same line: <i className="mr-1.5">E = mc²</i>and code<code className="ml-1.5 whitespace-nowrap rounded bg-muted px-1.5 py-0.5 font-mono text-[12.5px]">x = 42</code>.
          </p>
        </div>
      </div>
      <div className="flex justify-center border-t border-border/60 px-4 py-4">
        <span className="sheet flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[11.5px] text-muted-foreground">
          <span className="px-1.5 font-medium text-foreground/80">H</span><b className="px-1.5 text-foreground/80">B</b><i className="px-1.5 text-foreground/80">I</i>
          <span className="mx-1 h-4 w-px bg-border" /><span className="px-1.5">•</span><span className="px-1.5">“”</span><span className="px-1.5">Link</span>
          <span className="mx-1 h-4 w-px bg-border" /><span className="px-1.5">Slide</span><span className="px-1.5">Insert ▾</span>
        </span>
      </div>
    </div>
  );
}

/* The same words on stage. */
function SlidePlate() {
  return (
    <div className="relative overflow-hidden rounded-[28px] bg-[#171410] px-7 py-12 text-[#f0e8d8] shadow-pop sm:px-14 sm:py-20">
      <div className="text-[10.5px] uppercase tracking-[0.2em] text-[#a99c86]">The slide · same text</div>
      <div className="mt-6 font-serif text-[2.4rem] font-semibold leading-[1.05] sm:text-6xl">Less interface.<br />More page.</div>
      <div className="gold-line mt-7" />
      <p className="mt-6 max-w-md text-[14px] leading-6 text-[#a99c86]">
        Keyboard navigation, overview, speaker notes, fullscreen — and PowerPoint when you need it.
      </p>
      <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/10">
        <div className="h-full w-2/5 bg-[#c9a45c]" />
      </div>
      <span className="absolute bottom-4 right-6 text-[11px] text-[#a99c86]">2 / 5</span>
    </div>
  );
}

function MiniLines() {
  return (
    <div className="w-44 text-left">
      <div className="font-serif text-[17px] font-semibold leading-snug">On quiet tools</div>
      <div className="gold-line mt-2" style={{ width: 36 }} />
      <p className="mt-2.5 font-serif text-[13px] leading-5 text-foreground/80">
        A page should hold a thought the way a plate holds a photograph.
      </p>
    </div>
  );
}
function MiniSlide() {
  return (
    <div className="flex h-24 w-40 flex-col justify-center rounded-2xl bg-[#171410] px-4 text-[#f0e8d8]">
      <div className="font-serif text-[17px] font-semibold leading-tight">More page.</div>
      <div className="gold-line mt-2" style={{ width: 32 }} />
    </div>
  );
}
function MiniLink() {
  return (
    <div className="sheet max-w-full overflow-hidden text-ellipsis whitespace-nowrap rounded-full px-4 py-2 font-mono text-[11px] text-muted-foreground">
      zet-tel<span className="text-primary">#s=…</span>
    </div>
  );
}

/* Desktop outline: the document's headings, one click from the caret.
   Uses the width a notes app would give its list — no empty margins. */
function OutlineRail({ text, filename, onJump }: { text: string; filename: string; onJump: (at: number) => void }) {
  const [active, setActive] = useState(0);
  const headings = useMemo(() => {
    const out: { level: number; title: string; at: number }[] = [];
    let offset = 0;
    for (const line of text.split("\n")) {
      const m = line.match(/^(#{1,3})\s+(.+)$/);
      if (m) out.push({ level: m[1].length, title: m[2].trim(), at: offset });
      offset += line.length + 1;
    }
    return out;
  }, [text]);
  // Scrollspy: the active heading is the last one whose rendered
  // counterpart has scrolled past the reading line. Capture phase
  // sees the preview pane's own scroll, not just the window's.
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const els = Array.from(
        document.querySelectorAll<HTMLElement>("main .prose-zet h1, main .prose-zet h2, main .prose-zet h3"),
      ).filter((el) => el.getBoundingClientRect().width > 0 && !el.closest("aside") && !el.closest(".fixed"));
      if (!els.length) return;
      let idx = 0;
      els.forEach((el, i) => { if (el.getBoundingClientRect().top <= 190) idx = i; });
      setActive((prev) => (prev === Math.min(idx, headings.length - 1) ? prev : Math.min(idx, headings.length - 1)));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, true);
    return () => { window.removeEventListener("scroll", onScroll, true); if (raf) cancelAnimationFrame(raf); };
  }, [headings.length, text]);
  return (
    <aside className="scroll-clean sticky top-20 hidden max-h-[calc(100dvh-11rem)] overflow-y-auto pr-2 lg:block" aria-label="Document outline">
      <div className="px-2 pb-2 text-[10.5px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
        {filename.replace(/\.md$/i, "")}
      </div>
      {headings.length === 0 ? (
        <p className="px-2 text-[12px] leading-5 text-muted-foreground">Headings appear here as you write.</p>
      ) : (
        headings.map((h, i) => (
          <button
            key={`${h.at}-${i}`}
            onClick={() => { setActive(i); onJump(h.at); }}
            aria-current={i === active ? "true" : undefined}
            className={`block w-full truncate rounded-lg px-2 py-1 text-left transition hover:bg-muted/70 ${i === active ? "bg-muted text-foreground shadow-soft" : ""} ${h.level === 1 ? "font-serif text-[13.5px] font-semibold" : "text-[12.5px] text-foreground/80"}`}
            style={{ paddingLeft: `${8 + (h.level - 1) * 14}px` }}
          >
            {h.title}
          </button>
        ))
      )}
    </aside>
  );
}

/* Synced backdrop behind the source textarea: identical metrics, so
   headings read as headings and --- reads as a slide break while typing. */
function SourceBackdrop({ text, fontSize, serif, typewriter, scrollRef, split }: {
  text: string;
  fontSize: number;
  serif: boolean;
  typewriter: boolean;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  split: boolean;
}) {
  return (
    <div
      ref={scrollRef}
      aria-hidden="true"
      style={{
        fontSize: `${fontSize}px`,
        fontFamily: serif ? "var(--font-serif)" : "var(--font-mono)",
        paddingTop: typewriter ? "38vh" : undefined,
        paddingBottom: typewriter ? "38vh" : undefined,
      }}
      className={`zet-source-backdrop pointer-events-none absolute inset-x-0 top-0 overflow-hidden whitespace-pre-wrap break-words px-1 leading-[1.7] ${split ? "h-[34dvh] md:h-[calc(100dvh-11.5rem)]" : "h-[calc(100dvh-14rem)] sm:h-[calc(100dvh-11.5rem)]"}`}
    >
      {text.split("\n").map((line, i) => {
        const cls = /^#{1,6}\s/.test(line)
          ? "src-h"
          : /^\s*---\s*$/.test(line)
            ? "src-break"
            : undefined;
        return (
          <span key={i} className={cls}>
            {line || " "}
            {"\n"}
          </span>
        );
      })}
    </div>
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
    <section className="scrim fixed inset-0 z-[65] flex items-start justify-center px-3 pt-[10dvh]" onClick={onClose}>
      <div className="sheet zet-rise w-full max-w-xl rounded-3xl p-4 shadow-pop" onClick={(e) => e.stopPropagation()}>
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
        <div className="scroll-clean mt-3 max-h-[55dvh] overflow-y-auto border-t border-border/60 pt-2">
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

function Popover({ children, onClose, alignRight, wide, tall }: { children: React.ReactNode; onClose: () => void; alignRight?: boolean; wide?: boolean; tall?: boolean }) {
  const popRef = useRef<HTMLDivElement>(null);
  const [moreBelow, setMoreBelow] = useState(false);
  useEffect(() => {
    const el = popRef.current;
    if (!el || !tall) return;
    const check = () => setMoreBelow(el.scrollHeight - el.clientHeight - el.scrollTop > 6);
    check();
    el.addEventListener("scroll", check, { passive: true });
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", check); ro.disconnect(); };
  }, [tall]);
  useEffect(() => {
    const h = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest("[data-pop]") && !t.closest("button")) onClose();
    };
    window.addEventListener("mousedown", h);
    return () => window.removeEventListener("mousedown", h);
  }, [onClose]);
  return (
    <div className="relative mx-auto w-full max-w-[1100px]">
      <div
        data-pop
        ref={popRef}
        className={`sheet zet-pop absolute mt-1.5 ${alignRight ? "right-0" : "left-0"} ${wide ? "w-[300px] max-w-[calc(100vw-1rem)]" : "w-[220px]"} ${tall ? "scroll-clean max-h-[calc(100dvh-7.5rem)] overflow-y-auto overscroll-contain" : "overflow-hidden"} rounded-3xl p-1.5 text-[13px] shadow-pop`}
      >
        {children}
        {tall && moreBelow && (
          /* Scroll affordance, only while the menu really continues
             past the fold — always-on it half-faded the last item
             of a menu that already fit. */
          <div aria-hidden="true" className="pointer-events-none sticky bottom-0 -mb-1.5 -mt-7 h-7 bg-gradient-to-t from-[var(--surface-elevated)] to-transparent" />
        )}
      </div>
    </div>
  );
}

function MenuItem({ children, onClick, hint }: { children: React.ReactNode; onClick: () => void; hint?: string }) {
  return (
    <button
      onMouseDown={(e) => { e.preventDefault(); onClick(); }}
      className="flex w-full items-center justify-between rounded-xl px-2.5 py-1 text-left leading-5 text-foreground/90 transition hover:bg-accent"
    >
      <span>{children}</span>
      {hint && <span className="text-[10px] text-muted-foreground">{hint}</span>}
    </button>
  );
}

function Sep() { return <div className="my-0.5 h-px bg-border" />; }

function MenuGroup({ children }: { children: React.ReactNode }) {
  return <div className="px-2.5 pb-0 pt-1 text-[10.5px] font-medium uppercase leading-4 tracking-wider text-muted-foreground">{children}</div>;
}

function TB({ children, onClick, title }: { children: React.ReactNode; onClick: () => void; title: string }) {
  return (
    <button
      onMouseDown={(e) => { e.preventDefault(); onClick(); }}
      title={title}
      className="inline-flex h-7 min-w-[30px] items-center justify-center rounded-full px-1.5 text-foreground/80 transition hover:bg-muted hover:text-foreground"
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
function DotsIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg>; }
function PresentIcon() { return <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 16v4"/><path d="m8 20 4-4 4 4"/></svg>; }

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
