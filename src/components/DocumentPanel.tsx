import { useMemo, useState, type ReactNode } from "react";
import { MarkdownPreview } from "./MarkdownPreview";
import { DEFAULT_FEATURES } from "@/lib/md-features";

type Version = { id: string; at: number; text: string; name: string; label?: string };
type Template = { id: string; name: string; hint: string; body: string };

type Section = "create" | "templates" | "import" | "export" | "history" | "insert" | "tools";

type Props = {
  initialSection?: Section;
  onClose: () => void;
  filename: string;
  wordCount: number;
  minutes: number;
  templates: Template[];
  versions: Version[];

  onNewPage: () => void;
  onOpenSample: () => void;
  onOpenLearn: () => void;
  onOpenPresentation: () => void;
  onOpenSettings: () => void;

  onOpenFile: () => void;
  onPickImage: () => void;
  onPasteFromClipboard: () => void;

  onOpenExport: () => void;
  onQuickMd: () => void;
  onQuickPdf: () => void;
  onCopyMarkdown: () => void;
  onCopyRich: () => void;
  onCopyShareLink: () => void;

  onLoadTemplate: (t: Template) => void;
  onRestoreVersion: (v: Version) => void;
  onDeleteVersion: (id: string) => void;
  onSnapshot: () => void;

  onInsertBlock: (snippet: string) => void;
};

const NAV: { id: Section; label: string; hint: string }[] = [
  { id: "create", label: "Create", hint: "Start a new page or mode" },
  { id: "templates", label: "Templates", hint: "Ready-made layouts" },
  { id: "import", label: "Import", hint: "Files, images, clipboard" },
  { id: "export", label: "Export & share", hint: "PDF, HTML, PPTX, link" },
  { id: "insert", label: "Insert", hint: "Blocks, math, diagrams" },
  { id: "history", label: "History", hint: "Snapshots you can restore" },
  { id: "tools", label: "Tools", hint: "Stats, cleanup, TOC" },
];

export function DocumentPanel(p: Props) {
  const [section, setSection] = useState<Section>(p.initialSection ?? "create");

  return (
    <section className="fixed inset-0 z-[70] flex flex-col bg-background/95 backdrop-blur-xl">
      <header className="flex items-center justify-between border-b border-border/60 px-4 py-3 sm:px-6">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
            Document
          </div>
          <div className="truncate text-base font-semibold tracking-tight">{p.filename}</div>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden rounded-full bg-muted px-2.5 py-1 text-[11px] text-muted-foreground sm:inline-flex">
            {p.wordCount.toLocaleString()} words · {p.minutes} min
          </span>
          <button
            onClick={p.onClose}
            className="rounded-lg bg-foreground px-3 py-1.5 text-xs font-medium text-background hover:opacity-90"
          >
            Done
          </button>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-1 overflow-hidden md:grid-cols-[240px_1fr]">
        <nav className="scroll-clean overflow-y-auto border-b border-border/60 p-2 md:border-b-0 md:border-r">
          <div className="flex gap-2 overflow-x-auto md:flex-col md:overflow-visible">
            {NAV.map((n) => (
              <button
                key={n.id}
                onClick={() => setSection(n.id)}
                className={`group flex w-full min-w-fit items-start gap-2 rounded-xl px-3 py-2 text-left text-[13px] zet-trans ${
                  section === n.id
                    ? "bg-muted/80 text-foreground shadow-soft"
                    : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                }`}
              >
                <span
                  className={`mt-1 h-1.5 w-1.5 rounded-full ${section === n.id ? "bg-primary" : "bg-foreground/25"}`}
                />
                <span className="flex-1">
                  <span className="block font-medium">{n.label}</span>
                  <span className="hidden text-[11px] text-muted-foreground md:block">
                    {n.hint}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </nav>

        <div className="scroll-clean overflow-y-auto px-4 py-6 sm:px-10 sm:py-8">
          <div className="mx-auto max-w-3xl">
            {section === "create" && <Create p={p} />}
            {section === "templates" && <Templates p={p} />}
            {section === "import" && <Import p={p} />}
            {section === "export" && <Export p={p} />}
            {section === "insert" && <Insert p={p} />}
            {section === "history" && <History p={p} />}
            {section === "tools" && <Tools p={p} />}
          </div>
        </div>
      </div>
    </section>
  );
}

/* sections */

function Create({ p }: { p: Props }) {
  const items: TileProps[] = [
    {
      title: "New page",
      desc: "A clean, empty note.",
      accent: "bg-foreground text-background",
      onClick: p.onNewPage,
      kbd: "",
    },
    {
      title: "Presentation mode",
      desc: "Turn this page into slides with laser pointer, timer & PPTX export.",
      accent: "bg-primary/10 text-primary",
      onClick: p.onOpenPresentation,
      kbd: "F5",
    },
    {
      title: "Learn mode",
      desc: "Interactive guide to markdown, math, code and diagrams.",
      accent: "bg-emerald-500/10 text-emerald-600",
      onClick: p.onOpenLearn,
    },
    {
      title: "Settings",
      desc: "Appearance, editor typography, extensions, collaboration.",
      accent: "bg-muted text-foreground",
      onClick: p.onOpenSettings,
    },
    {
      title: "Load sample document",
      desc: "See math, code and diagrams together.",
      accent: "bg-amber-500/10 text-amber-700",
      onClick: p.onOpenSample,
    },
  ];
  return (
    <Group title="What next?" desc="Everything you can do with this page.">
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((i) => (
          <Tile key={i.title} {...i} />
        ))}
      </div>
    </Group>
  );
}

function Templates({ p }: { p: Props }) {
  return (
    <Group
      title="Templates"
      desc="Each template opens as a new note. Your current note is never replaced or touched."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {p.templates.map((t) => (
          <button
            key={t.id}
            onClick={() => p.onLoadTemplate(t)}
            className="group flex min-w-0 flex-col rounded-2xl border border-border bg-surface p-4 text-left shadow-soft zet-trans hover:border-primary/40"
          >
            <div className="text-[13px] font-semibold tracking-tight">{t.name}</div>
            <div className="mt-0.5 text-[12px] text-muted-foreground">{t.hint}</div>
            {/* Rendered, not raw: task checkboxes show as checkboxes.
                Long titles (a full date) wrap inside the card instead
                of clipping at its edge; heading margins are zeroed
                so the first line is never half-cut. */}
            <div className="template-preview pointer-events-none mt-3 h-28 min-w-0 break-words rounded-lg bg-muted/40 px-2.5 pb-2 pt-3">
              <MarkdownPreview source={t.body} features={DEFAULT_FEATURES} />
            </div>
          </button>
        ))}
      </div>
    </Group>
  );
}

function Import({ p }: { p: Props }) {
  const items: TileProps[] = [
    {
      title: "Open file…",
      desc: "Markdown, PDF, HTML, .zet.json bundles or images. PDFs keep text, tables & images.",
      onClick: p.onOpenFile,
    },
    {
      title: "Insert image",
      desc: "Pick, then crop, rotate, adjust brightness before embedding.",
      onClick: p.onPickImage,
    },
    {
      title: "Paste from clipboard",
      desc: "Open the clipboard text as a new note.",
      onClick: p.onPasteFromClipboard,
    },
  ];
  return (
    <Group title="Bring content in" desc="Drop files anywhere on the page too.">
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((i) => (
          <Tile key={i.title} {...i} />
        ))}
      </div>
    </Group>
  );
}

function Export({ p }: { p: Props }) {
  const items: TileProps[] = [
    {
      title: "Export panel",
      desc: "PDF, HTML, PPTX, markdown, rich text and share links with previews.",
      accent: "bg-primary/10 text-primary",
      onClick: p.onOpenExport,
    },
    { title: "Quick .md", desc: "Save the raw markdown file.", onClick: p.onQuickMd, kbd: "⌘S" },
    {
      title: "Print / PDF",
      desc: "Typeset A4 print layout — save as PDF in the dialog.",
      onClick: p.onQuickPdf,
      kbd: "⌘⇧P",
    },
    {
      title: "Copy markdown",
      desc: "Send raw text to your clipboard.",
      onClick: p.onCopyMarkdown,
    },
    {
      title: "Copy as rich text",
      desc: "Paste formatted into email or a document.",
      onClick: p.onCopyRich,
    },
    {
      title: "Share link…",
      desc: "Shows the URL that carries this note, ready to copy; opens as a new note.",
      onClick: p.onCopyShareLink,
      kbd: "",
    },
  ];
  return (
    <Group title="Export & share" desc="Take your page anywhere.">
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((i) => (
          <Tile key={i.title} {...i} />
        ))}
      </div>
    </Group>
  );
}

function Insert({ p }: { p: Props }) {
  const items = [
    {
      title: "Table",
      desc: "3×2 GFM table.",
      snippet: "| Column | Column | Column |\n|---|---|---|\n|   |   |   |\n|   |   |   |",
    },
    {
      title: "Task list",
      desc: "Actionable checklist.",
      snippet: "- [ ] First task\n- [ ] Second task\n- [ ] Third task",
    },
    {
      title: "Callout / quote",
      desc: "Set text apart.",
      snippet: "> **Note**\n> Something worth pausing on.",
    },
    {
      title: "Code block",
      desc: "TypeScript by default.",
      snippet: "```ts\n// your code here\n```",
    },
    {
      title: "Runnable Python",
      desc: "Executes in-browser.",
      snippet: "```python\nimport math\nprint('τ =', 2 * math.pi)\n```",
    },
    {
      title: "Mermaid flowchart",
      desc: "Diagram from text.",
      snippet:
        "```mermaid\nflowchart LR\n  A[Idea] --> B{Draft?}\n  B -- yes --> C[Publish]\n  B -- no --> A\n```",
    },
    {
      title: "Math block",
      desc: "Display equation with KaTeX.",
      snippet: "$$\n\\int_{-\\infty}^{\\infty} e^{-x^{2}}\\,dx = \\sqrt{\\pi}\n$$",
    },
    {
      title: "Highlight",
      desc: "Mark the point with ==highlight==.",
      snippet: "The ==point== of the paragraph.",
    },
    {
      title: "Wiki link",
      desc: "Link another note; backlinks appear in the library.",
      snippet: "See [[Another note]] for details.",
    },
    { title: "Slide separator", desc: "New slide in presentation mode.", snippet: "---" },
  ];
  return (
    <Group title="Insert a block" desc="Drops at your cursor.">
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((it) => (
          <Tile
            key={it.title}
            title={it.title}
            desc={it.desc}
            onClick={() => p.onInsertBlock(it.snippet)}
          />
        ))}
      </div>
    </Group>
  );
}

function History({ p }: { p: Props }) {
  return (
    <Group title="History" desc="Snapshots stay on this device. Restore anytime.">
      <div className="flex items-center gap-2">
        <button
          onClick={p.onSnapshot}
          className="rounded-md bg-foreground px-3 py-1.5 text-[12px] font-medium text-background hover:opacity-90"
        >
          Snapshot now
        </button>
        <span className="text-[11px] text-muted-foreground">
          Auto-saves every couple minutes when you change a lot.
        </span>
      </div>
      {p.versions.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-border p-6 text-center text-[13px] text-muted-foreground">
          Nothing saved yet.
        </div>
      ) : (
        <div className="mt-3 overflow-hidden rounded-xl border border-border">
          {p.versions.map((v, i) => (
            <div
              key={v.id}
              className={`flex items-center justify-between gap-3 px-3 py-2.5 ${i ? "border-t border-border" : ""}`}
            >
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium">
                  {v.name}{" "}
                  <span className="text-muted-foreground font-normal">
                    · {v.label ?? "snapshot"}
                  </span>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {new Date(v.at).toLocaleString()} · {v.text.length.toLocaleString()} chars
                </div>
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  onClick={() => p.onRestoreVersion(v)}
                  className="rounded-md bg-muted px-2 py-1 text-[11px] hover:bg-accent"
                >
                  Restore
                </button>
                <button
                  onClick={() => p.onDeleteVersion(v.id)}
                  className="rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:text-destructive"
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Group>
  );
}

function Tools({ p }: { p: Props }) {
  const stats = useMemo(
    () => [
      { label: "Words", value: p.wordCount.toLocaleString() },
      { label: "Reading time", value: `${p.minutes} min` },
    ],
    [p.wordCount, p.minutes],
  );
  return (
    <Group title="Tools" desc="Handy actions on the current page.">
      <div className="grid gap-3 sm:grid-cols-2">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-border bg-muted/30 p-3">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
              {s.label}
            </div>
            <div className="text-[14px] font-medium">{s.value}</div>
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-xl border border-border bg-surface/70 p-4 text-[13px] leading-6 text-muted-foreground">
        <div className="mb-2 text-[13px] font-medium text-foreground">Tip</div>
        Split a long page into slides by inserting{" "}
        <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">---</code> lines, then
        press <kbd className="rounded bg-muted px-1 py-0.5 font-mono text-[10px]">F5</kbd> to
        present.
      </div>
    </Group>
  );
}

/* primitives */

function Group({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      {desc && <p className="mt-0.5 text-[13px] text-muted-foreground">{desc}</p>}
      <div className="mt-5 space-y-4">{children}</div>
    </div>
  );
}

type TileProps = {
  title: string;
  desc: string;
  onClick: () => void;
  accent?: string;
  kbd?: string;
};
function Tile({ title, desc, onClick, accent, kbd }: TileProps) {
  return (
    <button
      onClick={onClick}
      className="group flex flex-col rounded-2xl border border-border bg-surface p-4 text-left shadow-soft zet-trans hover:-translate-y-[1px] hover:border-primary/40 hover:shadow-pop"
    >
      <div className="mb-1 flex items-start justify-between gap-3">
        <div className="text-[14px] font-semibold tracking-tight">{title}</div>
        {kbd && (
          <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            {kbd}
          </span>
        )}
      </div>
      <div className="text-[12px] leading-5 text-muted-foreground">{desc}</div>
      {accent && (
        <span
          className={`mt-3 inline-block w-fit rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wider ${accent}`}
        >
          Open
        </span>
      )}
    </button>
  );
}
