import { useEffect, useState, type ReactNode } from "react";
import { DEFAULT_FEATURES, type MdFeatures } from "./MarkdownPreview";

type LiveConfig = {
  alwaysEditing: boolean;
  autoPreview: boolean;
  mobileDefault: boolean;
  showButton: boolean;
};

type Section =
  | "appearance"
  | "editor"
  | "markdown"
  | "live"
  | "collab"
  | "shortcuts"
  | "about";

type Props = {
  onClose: () => void;
  theme: "light" | "dark" | "auto";
  setTheme: (t: "light" | "dark" | "auto") => void;
  fontSize: number;
  setFontSize: (n: number) => void;
  serifEditor: boolean;
  setSerifEditor: (b: boolean) => void;
  focus: boolean;
  setFocus: (b: boolean) => void;
  features: MdFeatures;
  setFeatures: (f: MdFeatures | ((p: MdFeatures) => MdFeatures)) => void;
  liveConfig: LiveConfig;
  setLiveConfig: (c: LiveConfig | ((p: LiveConfig) => LiveConfig)) => void;
  userName: string;
  setUserName: (s: string) => void;
  collabName: string;
  collabEnabled: boolean;
  collabRoom: string | null;
  collabStatus: string;
  collabPeers: number;
};

const NAV: { id: Section; label: string; icon: ReactNode; hint: string }[] = [
  { id: "appearance", label: "Appearance", hint: "Theme, density, focus", icon: <Dot /> },
  { id: "editor", label: "Editor", hint: "Typography & writing surface", icon: <Dot /> },
  { id: "markdown", label: "Markdown", hint: "Syntax & extensions", icon: <Dot /> },
  { id: "live", label: "Live mode", hint: "Single-pane behaviour", icon: <Dot /> },
  { id: "collab", label: "Collaboration", hint: "Display name & rooms", icon: <Dot /> },
  { id: "shortcuts", label: "Shortcuts", hint: "Keyboard reference", icon: <Dot /> },
  { id: "about", label: "About", hint: "Build & credits", icon: <Dot /> },
];

export function SettingsPanel(p: Props) {
  const [section, setSection] = useState<Section>("appearance");
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") p.onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [p]);

  return (
    <section className="scrim fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6" onMouseDown={p.onClose}>
      <div
        className="sheet zet-pop flex max-h-[min(680px,94dvh)] w-full max-w-3xl flex-col overflow-hidden rounded-[28px] border border-border shadow-pop"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Settings"
      >
      <header className="flex items-center justify-between border-b border-border/60 px-5 py-3.5 sm:px-7">
        <div>
          <div className="text-[10.5px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Preferences</div>
          <div className="text-base font-semibold tracking-tight">Settings</div>
        </div>
        <button onClick={p.onClose} className="rounded-lg bg-foreground px-3 py-1.5 text-xs font-medium text-background hover:opacity-90">Done</button>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-[220px_1fr]">
        {/* Sidebar */}
        <nav className="scroll-clean relative min-h-0 overflow-y-auto border-b border-border/60 p-2 md:border-b-0 md:border-r">
          <div className="zet-noscroll flex gap-1 overflow-x-auto pl-1 pr-10 md:flex-col md:overflow-visible md:px-0">
            {NAV.map((n) => (
              <button
                key={n.id}
                onClick={() => setSection(n.id)}
                className={`group flex w-full min-w-fit items-start gap-2 rounded-xl px-3 py-2 text-left text-[12.5px] transition ${
                  section === n.id ? "bg-muted text-foreground shadow-soft" : "text-foreground/75 hover:bg-muted/60 hover:text-foreground"
                }`}
              >
                <span className="flex-1">
                  <span className="block font-medium">{n.label}</span>
                  <span className="hidden text-[10.5px] leading-4 text-muted-foreground md:block">{n.hint}</span>
                </span>
              </button>
            ))}
          </div>
          {/* Scroll affordance: fade plus a chevron pill, so the row
              never reads as complete when it continues past the
              edge (the fade alone was invisible in validation). */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 z-10 flex w-14 items-center justify-end bg-gradient-to-l from-[var(--surface-elevated)] via-[var(--surface-elevated)]/85 to-transparent pr-1 md:hidden">
            <span className="sheet grid h-6 w-6 place-items-center rounded-full border border-border text-[13px] leading-none text-muted-foreground shadow-soft">›</span>
          </div>
        </nav>

        {/* Content */}
        <div className="scroll-clean min-h-0 overflow-y-auto px-5 py-6 sm:px-8">
          <div className="max-w-xl">
            {section === "appearance" && <Appearance p={p} />}
            {section === "editor" && <Editor p={p} />}
            {section === "markdown" && <Markdown p={p} />}
            {section === "live" && <Live p={p} />}
            {section === "collab" && <Collab p={p} />}
            {section === "shortcuts" && <Shortcuts />}
            {section === "about" && <About />}
          </div>
        </div>
      </div>
      </div>
    </section>
  );
}

/* sections */

function Appearance({ p }: { p: Props }) {
  return (
    <Group title="Theme" desc="Use system colors or pin a side.">
      <div className="grid grid-cols-3 gap-2">
        {(["light", "auto", "dark"] as const).map((v) => (
          <button
            key={v}
            onClick={() => p.setTheme(v)}
            className={`rounded-xl border p-3 text-left text-xs transition ${
              p.theme === v ? "border-primary/60 bg-primary/5 shadow-soft" : "border-border hover:bg-muted/40"
            }`}
          >
            <div
              aria-hidden="true"
              className="mb-2 flex h-14 w-full flex-col justify-center gap-1 overflow-hidden rounded-lg border px-2.5"
              style={
                v === "dark"
                  ? { background: "#171410", borderColor: "rgba(201,164,92,0.35)" }
                  : v === "light"
                    ? { background: "#f7f2e9", borderColor: "rgba(176,141,79,0.4)" }
                    : { background: "linear-gradient(to right, #f7f2e9 50%, #171410 50%)", borderColor: "rgba(176,141,79,0.4)" }
              }
            >
              <span
                className="font-serif text-[11px] font-semibold leading-none"
                style={{ color: v === "dark" ? "#f0e8d8" : "#2b2620" }}
              >
                Aa
              </span>
              <span className="block h-[3px] w-3/5 rounded-full" style={{ background: v === "dark" ? "rgba(240,232,216,0.55)" : "rgba(43,38,32,0.45)" }} />
              <span
                className="block h-[3px] w-4/5 rounded-full"
                style={{ background: v === "dark" ? "rgba(240,232,216,0.4)" : "rgba(43,38,32,0.35)" }}
              />
            </div>
            <div className="font-medium capitalize">{v}</div>
            <div className="text-[10.5px] text-muted-foreground">
              {v === "auto" ? "Follow system" : v === "light" ? "Paper" : "Evening"}
            </div>
          </button>
        ))}
      </div>

      <RowToggle title="Focus mode" desc="Hide all chrome to clear the page." value={p.focus} onChange={p.setFocus} />
    </Group>
  );
}

function Editor({ p }: { p: Props }) {
  return (
    <Group title="Typography" desc="How the writing surface feels.">
      <Sub title="Editor font" desc="Mono is precise. Serif reads like a draft.">
        <div className="flex gap-2">
          {(["mono", "serif"] as const).map((v) => (
            <button
              key={v}
              onClick={() => p.setSerifEditor(v === "serif")}
              style={{ fontFamily: v === "serif" ? "var(--font-serif)" : "var(--font-mono)" }}
              className={`flex-1 rounded-xl border px-3 py-3 text-sm transition ${
                (v === "serif") === p.serifEditor ? "border-primary/60 bg-primary/5" : "border-border hover:bg-muted/40"
              }`}
            >
              Aa <span className="ml-1 text-[10.5px] text-muted-foreground">{v}</span>
            </button>
          ))}
        </div>
      </Sub>

      <Sub title={`Text size · ${p.fontSize}px`} desc="Comfort for long sessions.">
        <input
          type="range"
          min={12}
          max={22}
          value={p.fontSize}
          onChange={(e) => p.setFontSize(Number(e.target.value))}
          className="w-full accent-foreground"
        />
        <div className="mt-1 flex justify-between text-[10px] text-muted-foreground"><span>12</span><span>22</span></div>
      </Sub>
    </Group>
  );
}

function Markdown({ p }: { p: Props }) {
  const set = (k: keyof MdFeatures) => (v: boolean) => p.setFeatures((f) => ({ ...f, [k]: v }));
  const groups: { title: string; rows: [keyof MdFeatures, string, string][] }[] = [
    {
      title: "Core",
      rows: [
        ["gfm", "GitHub-flavoured markdown", "Tables, task lists, strikethrough"],
        ["breaks", "Soft line breaks", "Single newlines become <br>"],
        ["emoji", "Emoji shortcodes", ":sparkles: → ✨"],
      ],
    },
    {
      title: "Rich content",
      rows: [
        ["math", "Math (KaTeX)", "$inline$ and $$display$$"],
        ["highlight", "Syntax highlighting", "Color-coded code blocks"],
        ["runnable", "Runnable Python", "Pyodide in the browser"],
        ["mermaid", "Mermaid diagrams", "Flowcharts, sequence, pie"],
        ["html", "Inline HTML", "Drop in raw HTML when needed"],
      ],
    },
    {
      title: "Structure",
      rows: [
        ["slugs", "Heading IDs", "Stable anchors for deep links"],
        ["autolink", "Autolink headings", "Each heading is a link"],
      ],
    },
  ];
  return (
    <Group title="Markdown features" desc="Toggle individual extensions for the preview.">
      {groups.map((g) => (
        <div key={g.title} className="mb-4 last:mb-0">
          <div className="mb-2 text-[10.5px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{g.title}</div>
          <div className="overflow-hidden rounded-xl border border-border">
            {g.rows.map(([k, title, desc], i) => (
              <div key={String(k)} className={`flex items-center justify-between gap-3 px-3 py-2.5 ${i ? "border-t border-border" : ""}`}>
                <div className="min-w-0">
                  <div className="text-[13px] font-medium">{title}</div>
                  <div className="text-[11px] text-muted-foreground">{desc}</div>
                </div>
                <Toggle on={p.features[k]} onChange={set(k)} />
              </div>
            ))}
          </div>
        </div>
      ))}
      <button
        onClick={() => p.setFeatures(DEFAULT_FEATURES)}
        className="mt-2 rounded-md border border-border px-3 py-1.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        Reset to defaults
      </button>
    </Group>
  );
}

function Live({ p }: { p: Props }) {
  const set = (k: keyof LiveConfig) => (v: boolean) => p.setLiveConfig((c) => ({ ...c, [k]: v }));
  return (
    <Group title="Live mode" desc="WYSIWYG-style single pane. Great on phones.">
      <RowToggle title="Always editing" desc="Skip tap-to-edit; the editor is always live." value={p.liveConfig.alwaysEditing} onChange={set("alwaysEditing")} />
      <RowToggle title="Auto-preview on blur" desc="Return to preview when focus leaves the editor." value={p.liveConfig.autoPreview} onChange={set("autoPreview")} />
      <RowToggle title="Default on mobile" desc="Use Live as the starting mode on phones." value={p.liveConfig.mobileDefault} onChange={set("mobileDefault")} />
    </Group>
  );
}

function Collab({ p }: { p: Props }) {
  return (
    <Group title="Collaboration" desc="Live cursors and shared edits over a Cloud room.">
      <Sub title="Display name" desc="What other people see next to your cursor.">
        <input
          value={p.userName || p.collabName}
          onChange={(e) => p.setUserName(e.target.value)}
          placeholder={p.collabName}
          className="w-full rounded-md bg-muted/60 px-3 py-2 text-sm outline-none focus:bg-muted"
        />
      </Sub>
      <div className="mt-4 rounded-xl border border-border bg-muted/30 p-3 text-[12px]">
        <div className="mb-1 font-medium">Status</div>
        <div className="text-muted-foreground">
          {p.collabEnabled
            ? `Connected · room ${p.collabRoom} · ${p.collabPeers} peer${p.collabPeers === 1 ? "" : "s"} · ${p.collabStatus}`
            : "Not in a room. Open Share to start one."}
        </div>
      </div>
    </Group>
  );
}

function Shortcuts() {
  const rows: [string, string][] = [
    ["⌘P", "Cycle write · live · read"],
    ["⌘S", "Export markdown"],
    ["⌘⇧P", "Export PDF"],
    ["⌘K", "Copy share link"],
    ["⇧⌘S", "Snapshot version"],
    ["⌘B / ⌘I", "Bold / italic"],
    ["⌘.", "Toggle focus mode"],
    ["Tab", "Insert two spaces"],
  ];
  return (
    <Group title="Keyboard" desc="Everything you can do without leaving the page.">
      <div className="overflow-hidden rounded-xl border border-border">
        {rows.map(([k, d], i) => (
          <div key={k} className={`flex items-center justify-between gap-3 px-3 py-2 text-[12.5px] ${i ? "border-t border-border" : ""}`}>
            <span>{d}</span>
            <kbd className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] text-foreground/80">{k}</kbd>
          </div>
        ))}
      </div>
    </Group>
  );
}

function About() {
  return (
    <Group title="zettel" desc="A single page for writing, math, code, diagrams and presentations.">
      <p className="text-[13px] leading-6 text-muted-foreground">
        Everything stays in your browser until you choose to export or share. Your text is never sent to a server. Live rooms use a peer relay, not a database — close the tab and nothing is left behind.
      </p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Stat label="Render engine" value="react-markdown · KaTeX" />
        <Stat label="Code runtime" value="Pyodide · Mermaid" />
        <Stat label="Storage" value="Local · IndexedDB" />
        <Stat label="Transport" value="Cloud realtime" />
      </div>
    </Group>
  );
}

/* primitives */

function Group({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      {desc && <p className="mt-0.5 text-[12.5px] text-muted-foreground">{desc}</p>}
      <div className="mt-5 space-y-4">{children}</div>
    </div>
  );
}

function Sub({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-surface/60 p-3">
      <div className="mb-2">
        <div className="text-[12.5px] font-medium">{title}</div>
        {desc && <div className="text-[11px] text-muted-foreground">{desc}</div>}
      </div>
      {children}
    </div>
  );
}

function RowToggle({ title, desc, value, onChange }: { title: string; desc: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface/60 p-3">
      <div className="min-w-0">
        <div className="text-[13px] font-medium">{title}</div>
        <div className="text-[11px] text-muted-foreground">{desc}</div>
      </div>
      <Toggle on={value} onChange={onChange} />
    </div>
  );
}

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!on)}
      className={`relative h-6 w-10 shrink-0 rounded-full border transition ${on ? "border-transparent bg-foreground" : "border-border bg-[color-mix(in_oklab,var(--foreground)_22%,transparent)]"}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-background shadow transition ${on ? "left-[18px]" : "left-0.5"}`} />
    </button>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-muted/30 p-3">
      <div className="text-[10.5px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="text-[13px] font-medium">{value}</div>
    </div>
  );
}

function Dot() { return <span className="block h-1.5 w-1.5 rounded-full bg-foreground/30" />; }
