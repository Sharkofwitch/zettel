import { useEffect, useMemo, useState } from "react";
import { MarkdownPreview, DEFAULT_FEATURES } from "./MarkdownPreview";

type Group = "basics" | "structure" | "advanced" | "media" | "presenting";

type LearnCard = {
  group: Group;
  title: string;
  command: string;
  snippet: string;
  note: string;
  tags?: string[];
};

const CARDS: LearnCard[] = [
  {
    group: "basics",
    title: "Headings",
    command: "# ## ###",
    snippet: "# Page title\n## Section\n### Detail",
    note: "Create hierarchy and presentation slides.",
    tags: ["title", "section"],
  },
  {
    group: "basics",
    title: "Emphasis",
    command: "**bold** *italic*",
    snippet: "Make it **bold**, *italic*, or ~~removed~~.",
    note: "Works inline with normal text.",
    tags: ["bold", "italic"],
  },
  {
    group: "basics",
    title: "Inline code",
    command: "`code`",
    snippet: "Use `const value = 42` inside a sentence.",
    note: "Single backticks stay inline.",
    tags: ["code"],
  },
  {
    group: "basics",
    title: "Links",
    command: "[label](url)",
    snippet: "Visit [zet.tel](https://zet.tel) for the latest build.",
    note: "Markdown's native link syntax.",
    tags: ["url", "anchor"],
  },

  {
    group: "structure",
    title: "Tasks",
    command: "- [ ]",
    snippet: "- [x] Draft\n- [ ] Review\n- [ ] Publish",
    note: "Checklists you can tick in place.",
    tags: ["todo", "checklist"],
  },
  {
    group: "structure",
    title: "Tables",
    command: "| a | b |",
    snippet: "| Feature | Status |\n|---|---|\n| Print / PDF | ready |\n| Rooms | last writer wins |",
    note: "Powered by GitHub-flavoured markdown.",
    tags: ["grid"],
  },
  {
    group: "structure",
    title: "Quotes",
    command: "> quote",
    snippet: "> Less interface. More page.\n>\n> — Zettel",
    note: "Set apart from the running text.",
    tags: ["citation"],
  },
  {
    group: "structure",
    title: "Footnotes",
    command: "[^1]",
    snippet: "Standing on the shoulders of giants[^1].\n\n[^1]: Newton, 1675.",
    note: "Great for citations and asides.",
    tags: ["citation"],
  },

  {
    group: "advanced",
    title: "Math",
    command: "$...$",
    snippet: "Inline $E = mc^2$\n\n$$\n\\int_0^1 x\\,dx = \\tfrac12\n$$",
    note: "LaTeX rendering with KaTeX.",
    tags: ["latex"],
  },
  {
    group: "advanced",
    title: "Python",
    command: "```python",
    snippet: "```python\nimport math\nprint(math.pi)\n```",
    note: "Runnable blocks execute in the browser.",
    tags: ["code", "run"],
  },
  {
    group: "advanced",
    title: "Mermaid",
    command: "```mermaid",
    snippet: "```mermaid\nflowchart LR\n  Idea --> Draft --> Share\n```",
    note: "Flowcharts, sequences and more.",
    tags: ["diagram"],
  },
  {
    group: "advanced",
    title: "Wiki links & tags",
    command: "[[note]] #tag",
    snippet: "Link notes with [[Another note]] and organise with #ideas.",
    note: "Backlinks appear under the note list. Raw HTML is shown as text, never run.",
    tags: ["links", "tags"],
  },

  {
    group: "media",
    title: "Images",
    command: "![alt](url)",
    snippet: "![figure](https://picsum.photos/600/300)",
    note: "Paste, drop, or pick from disk.",
    tags: ["image"],
  },
  {
    group: "media",
    title: "Embedded images",
    command: "paste / drop",
    snippet:
      "Paste an image directly into the editor — it's stored locally\nand referenced by content hash.",
    note: "Cropping, rotate and tone tools open before insert.",
    tags: ["image"],
  },

  {
    group: "presenting",
    title: "Slides",
    command: "---",
    snippet: "# Opening\n\nOne idea per slide.\n\n---\n\n# Next slide\n\nAnother idea.",
    note: "Rule between sections becomes a slide break.",
    tags: ["present"],
  },
  {
    group: "presenting",
    title: "Speaker emphasis",
    command: "==mark==",
    snippet: "The point you want to **emphasise** can be ==highlighted== on stage.",
    note: "Use sparingly for the punchline.",
    tags: ["present"],
  },
];

const GROUP_LABEL: Record<Group, string> = {
  basics: "Basics",
  structure: "Structure",
  advanced: "Advanced",
  media: "Media",
  presenting: "Presenting",
};

type Props = {
  onClose: () => void;
  onInsert: (snippet: string) => void;
  onOpenGuide: (kind: "beginner" | "advanced" | "cheatsheet") => void;
};

export function LearnMode({ onClose, onInsert, onOpenGuide }: Props) {
  const [group, setGroup] = useState<Group | "all">("basics");
  const [q, setQ] = useState("");
  const [learned, setLearned] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem("zet.tel:learned") ?? "[]"));
    } catch {
      return new Set();
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("zet.tel:learned", JSON.stringify([...learned]));
    } catch {}
  }, [learned]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  const cards = useMemo(() => {
    let c = CARDS;
    if (group !== "all") c = c.filter((x) => x.group === group);
    if (q.trim()) {
      const needle = q.toLowerCase();
      c = c.filter(
        (x) =>
          x.title.toLowerCase().includes(needle) ||
          x.note.toLowerCase().includes(needle) ||
          x.command.toLowerCase().includes(needle) ||
          x.tags?.some((t) => t.includes(needle)),
      );
    }
    return c;
  }, [group, q]);

  const progress = Math.round((learned.size / CARDS.length) * 100);

  const toggleLearned = (title: string) =>
    setLearned((prev) => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });

  return (
    <section className="fixed inset-0 z-[65] overflow-y-auto bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-surface/90 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold tracking-tight">Learn zettel</div>
            <div className="text-[11px] text-muted-foreground">
              Markdown, diagrams, math, code, images and presentations
            </div>
          </div>
          <div className="hidden flex-1 max-w-xs sm:block">
            <div className="relative">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search commands… (e.g. table, math)"
                className="w-full rounded-full bg-muted/60 px-4 py-1.5 text-[12px] outline-none focus:bg-muted"
              />
            </div>
          </div>
          <button
            className="rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background hover:opacity-90"
            onClick={onClose}
          >
            Back to writing
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        {/* Hero */}
        <div className="learn-hero relative mb-6 overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-surface via-surface to-primary/[0.06] p-6 sm:p-9">
          <div
            className="absolute -right-12 -top-12 h-44 w-44 rounded-full bg-primary/15 blur-3xl"
          />
          <div
            className="absolute -bottom-16 left-1/3 h-44 w-44 rounded-full bg-emerald-500/10 blur-3xl"
          />
          <div className="relative">
            <p className="mb-2 text-xs font-medium uppercase tracking-[0.16em] text-primary">
              Interactive guide
            </p>
            <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">
              See the command, the markdown, and the rendered result — all at once.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
              Pick a card to copy it straight into your page, or open one of the guides for a full
              walk-through.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button
                className="rounded-md bg-foreground px-3 py-2 text-xs font-medium text-background hover:opacity-90"
                onClick={() => onOpenGuide("beginner")}
              >
                Open beginner guide
              </button>
              <button
                className="rounded-md border border-border bg-background/50 px-3 py-2 text-xs hover:bg-muted"
                onClick={() => onOpenGuide("advanced")}
              >
                Advanced features
              </button>
              <button
                className="rounded-md border border-border bg-background/50 px-3 py-2 text-xs hover:bg-muted"
                onClick={() => onOpenGuide("cheatsheet")}
              >
                Cheatsheet
              </button>
            </div>

            {/* Progress */}
            <div className="mt-6 max-w-sm">
              <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
                <span>Your progress · {learned.size}/{CARDS.length}</span>
                <span>{progress}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-foreground transition-[width] duration-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Mobile search */}
        <div className="mb-3 block sm:hidden">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search…"
            className="w-full rounded-full bg-muted/60 px-4 py-2 text-[12px] outline-none focus:bg-muted"
          />
        </div>

        {/* Filter chips */}
        <div className="mb-5 flex flex-wrap gap-1 rounded-2xl bg-muted/40 p-1 text-xs">
          {(["all", "basics", "structure", "advanced", "media", "presenting"] as const).map((g) => (
            <button
              key={g}
              onClick={() => setGroup(g)}
              className={`rounded-xl px-3 py-1.5 capitalize zet-trans ${
                group === g
                  ? "bg-background shadow-soft text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {g === "all" ? "Everything" : GROUP_LABEL[g]}
            </button>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {cards.map((card) => {
            const done = learned.has(card.title);
            return (
              <article
                key={card.title}
                className={`group relative flex flex-col rounded-2xl border bg-surface p-4 shadow-soft zet-trans hover:-translate-y-0.5 hover:border-primary/40 ${done ? "border-emerald-500/40" : "border-border"}`}
              >
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold tracking-tight">{card.title}</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">{card.note}</p>
                  </div>
                  <code className="rounded-md bg-muted px-2 py-1 font-mono text-[11px] text-muted-foreground">
                    {card.command}
                  </code>
                </div>
                <pre className="scroll-clean mb-3 overflow-x-auto rounded-lg bg-muted p-3 text-xs leading-relaxed">
                  <code>{card.snippet}</code>
                </pre>
                <div className="learn-preview mb-3 rounded-lg border border-border bg-background p-3">
                  <MarkdownPreview source={card.snippet} features={DEFAULT_FEATURES} />
                </div>
                <div className="mt-auto flex gap-2">
                  <button
                    className="flex-1 rounded-md bg-foreground px-3 py-2 text-xs font-medium text-background hover:opacity-90"
                    onClick={() => onInsert(card.snippet)}
                  >
                    Insert
                  </button>
                  <button
                    className="rounded-md border border-border px-3 py-2 text-xs hover:bg-muted"
                    onClick={() => navigator.clipboard.writeText(card.snippet)}
                  >
                    Copy
                  </button>
                  <button
                    onClick={() => toggleLearned(card.title)}
                    aria-label={done ? "Mark unlearned" : "Mark learned"}
                    className={`rounded-md border px-3 py-2 text-xs zet-trans ${
                      done
                        ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-border hover:bg-muted"
                    }`}
                  >
                    {done ? "✓" : "○"}
                  </button>
                </div>
              </article>
            );
          })}
          {cards.length === 0 && (
            <div className="col-span-full rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
              No commands matched <span className="font-medium">{q}</span>.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
