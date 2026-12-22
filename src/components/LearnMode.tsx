import { useEffect, useMemo, useState } from "react";
import { MarkdownPreview } from "./MarkdownPreview";
import { DEFAULT_FEATURES } from "@/lib/md-features";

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
    snippet: "Visit [zettel](https://zettel.jsz1.me) for the latest build.",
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
    snippet:
      "| Feature | Status |\n|---|---|\n| Print / PDF | ready |\n| Rooms | last writer wins |",
    note: "Powered by GitHub-flavoured markdown.",
    tags: ["grid"],
  },
  {
    group: "structure",
    title: "Quotes",
    command: "> quote",
    snippet: "> Less interface. More page.\n>\n> — zettel",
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

type GuideKind = "beginner" | "advanced" | "cheatsheet";

type UseCase = {
  id: string;
  title: string;
  outcome: string;
  steps: [string, string, string];
  starter: string;
  guide: GuideKind;
  guideLabel: string;
};

const USE_CASES: UseCase[] = [
  {
    id: "lecture-notes",
    title: "Lecture notes",
    outcome: "Capture the argument while it is fresh, then turn gaps into questions.",
    steps: [
      "Write the main claim of each section as a heading.",
      "Add one concrete example under every new concept.",
      "End with open questions and a three-line summary.",
    ],
    starter: [
      "# Lecture notes — [topic]",
      "",
      "**Course:** [name] · **Date:** [date]",
      "",
      "## Main idea",
      "",
      "[The one claim this session was building towards.]",
      "",
      "## Key concepts",
      "",
      "### [Concept]",
      "",
      "- Definition in my own words:",
      "- Example:",
      "- Why it matters:",
      "",
      "## Worked example",
      "",
      "[Follow the example step by step; note where it could break.]",
      "",
      "## Open questions",
      "",
      "- [ ] [Question to ask or look up]",
      "- [ ] [Term to define precisely]",
      "",
      "## Summary",
      "",
      "1. ",
      "2. ",
      "3. ",
    ].join("\n"),
    guide: "beginner",
    guideLabel: "Pairs with the beginner guide",
  },
  {
    id: "essay",
    title: "Essay",
    outcome: "A thesis first, evidence second — structure before sentences.",
    steps: [
      "State your thesis in one sentence before drafting.",
      "Give each argument its own heading and one piece of evidence.",
      "Answer the strongest counterargument, then conclude.",
    ],
    starter: [
      "# [Essay title]",
      "",
      "> **Thesis:** [One sentence someone could disagree with.]",
      "",
      "## Introduction",
      "",
      "[Context, the question, and why it matters. End on the thesis.]",
      "",
      "## Argument one — [claim]",
      "",
      "[Reasoning.] Evidence: [example or quotation][^1].",
      "",
      "## Argument two — [claim]",
      "",
      "[Reasoning.] Evidence: [example or quotation][^2].",
      "",
      "## Counterargument",
      "",
      "[The strongest objection, stated fairly — then your reply.]",
      "",
      "## Conclusion",
      "",
      "[Restate the thesis in light of the evidence. No new claims.]",
      "",
      "[^1]: [Author, title, year, page.]",
      "[^2]: [Author, title, year, page.]",
    ].join("\n"),
    guide: "cheatsheet",
    guideLabel: "Pairs with the cheatsheet (footnotes, quotes)",
  },
  {
    id: "talk-slides",
    title: "Talk / slides",
    outcome: "One idea per slide; the page becomes the deck.",
    steps: [
      "Write the talk as headings first — that is your outline.",
      "Separate slides with a horizontal rule (---).",
      "Highlight only the one line each slide exists for.",
    ],
    starter: [
      "# [Talk title]",
      "",
      "[Your name] · [occasion]",
      "",
      "---",
      "",
      "## The problem",
      "",
      "[One sentence. One image or number if it helps.]",
      "",
      "---",
      "",
      "## The idea",
      "",
      "- [Point one]",
      "- [Point two]",
      "- [Point three]",
      "",
      "> ==[The line the audience should remember.]==",
      "",
      "---",
      "",
      "## What happens next",
      "",
      "- [ ] [First step]",
      "- [ ] [Second step]",
      "",
      "---",
      "",
      "# Thank you",
      "",
      "[Contact or link]",
    ].join("\n"),
    guide: "advanced",
    guideLabel: "Pairs with advanced features (presenting)",
  },
  {
    id: "research",
    title: "Research",
    outcome: "Keep question, sources and findings in one traceable page.",
    steps: [
      "Write the research question and your current best guess.",
      "Log every source in the table as you read it, not afterwards.",
      "Separate findings from interpretation, and link related notes.",
    ],
    starter: [
      "# Research — [topic] #research",
      "",
      "## Question",
      "",
      "[What exactly do I want to find out?]",
      "",
      "**Current guess:** [Hypothesis, so I notice when evidence disagrees.]",
      "",
      "## Sources",
      "",
      "| Source | Type | Key claim | Trust |",
      "|---|---|---|---|",
      "| [Author, year] | paper / book / data | [claim] | high / medium / low |",
      "",
      "## Findings",
      "",
      "- [Finding, with citation][^1]",
      "- [Finding that contradicts the guess]",
      "",
      "## Interpretation",
      "",
      "[What the findings mean — kept apart from the findings themselves.]",
      "",
      "## Open threads",
      "",
      "- [ ] [Follow-up question] — see [[Related note]]",
      "",
      "[^1]: [Full reference.]",
    ].join("\n"),
    guide: "advanced",
    guideLabel: "Pairs with advanced features (wiki links, tables)",
  },
  {
    id: "meeting",
    title: "Meeting",
    outcome: "Decisions and owners, written down before people leave.",
    steps: [
      "Share the agenda headings before the meeting starts.",
      "Record decisions as they happen, not from memory later.",
      "Every action gets an owner and a date, as a task.",
    ],
    starter: [
      "# Meeting — [team / topic]",
      "",
      "**Date:** [date] · **Present:** [names]",
      "",
      "## Agenda",
      "",
      "1. [Topic] — [owner]",
      "2. [Topic] — [owner]",
      "",
      "## Notes",
      "",
      "### [Topic]",
      "",
      "- [Key point raised]",
      "- [Disagreement or risk noted]",
      "",
      "## Decisions",
      "",
      "- **Decided:** [decision] — because [reason].",
      "",
      "## Actions",
      "",
      "- [ ] [Action] — [owner], by [date]",
      "- [ ] [Action] — [owner], by [date]",
      "",
      "## Next meeting",
      "",
      "[Date, and the one question it must answer.]",
    ].join("\n"),
    guide: "cheatsheet",
    guideLabel: "Pairs with the cheatsheet (tasks, tables)",
  },
  {
    id: "poem",
    title: "Poem",
    outcome: "Verses stay verses — line breaks exactly where you put them.",
    steps: [
      "End each line with two spaces to keep the line break.",
      "Separate stanzas with a blank line.",
      "Keep variants below the poem, not inside it.",
    ],
    starter: [
      "# [Title]",
      "",
      "[First line — end lines with two spaces]  ",
      "[second line]  ",
      "[third line, letting the image land.]",
      "",
      "[New stanza, a turn in the thought]  ",
      "[another line]  ",
      "[closing line.]",
      "",
      "---",
      "",
      "*Working notes:* [the image, the rhythm, what to cut.]",
      "",
      "- Variant: [alternative line worth testing]",
      "- [ ] Read aloud once before revising",
    ].join("\n"),
    guide: "beginner",
    guideLabel: "Pairs with the beginner guide",
  },
  {
    id: "portfolio",
    title: "Portfolio",
    outcome: "Selected work up front, with the story behind each piece.",
    steps: [
      "Lead with three pieces, not thirty — selection is the statement.",
      "For each piece: image, one line on the idea, one on your role.",
      "Close with a short about section and a single contact link.",
    ],
    starter: [
      "# [Your name]",
      "",
      "[One line: what you make, and for whom.]",
      "",
      "## Selected work",
      "",
      "### [Project one]",
      "",
      "![[Project one — describe the image for screen readers]]([image-url])",
      "",
      "[The idea in one sentence. Your role, tools, and outcome.]",
      "",
      "[See the project](https://example.com)",
      "",
      "### [Project two]",
      "",
      "![[Project two — describe the image]]([image-url])",
      "",
      "[The idea in one sentence. Your role, tools, and outcome.]",
      "",
      "## About",
      "",
      "[Two or three sentences: background, current focus, what you are looking for.]",
      "",
      "## Contact",
      "",
      "[you@example.com](mailto:you@example.com)",
    ].join("\n"),
    guide: "advanced",
    guideLabel: "Pairs with advanced features (images, links)",
  },
  {
    id: "exam-prep",
    title: "Exam prep",
    outcome: "A map of what you know, what you don't, and when to revisit it.",
    steps: [
      "List every topic and rate your confidence honestly.",
      "Practise the weakest topics first, in the exam's own format.",
      "Log every mistake with its cause, and schedule the next review.",
    ],
    starter: [
      "# Exam prep — [subject]",
      "",
      "**Exam date:** [date] · **Format:** [written / oral, duration]",
      "",
      "## Topic map",
      "",
      "| Topic | Confidence | Last practised | Next review |",
      "|---|---|---|---|",
      "| [Topic] | low / medium / high | [date] | [date] |",
      "",
      "## Key formulas and definitions",
      "",
      "- [Definition in my own words]",
      "- Inline math looks like $a^2 + b^2 = c^2$.",
      "",
      "## Practice",
      "",
      "- [ ] Timed mock under exam conditions",
      "- [ ] Rework every wrong answer without notes",
      "- [ ] Explain [hardest topic] out loud, start to finish",
      "",
      "## Mistake log",
      "",
      "| Mistake | Cause | Fix |",
      "|---|---|---|",
      "| [what went wrong] | [gap / slip / time] | [what to drill] |",
    ].join("\n"),
    guide: "advanced",
    guideLabel: "Pairs with advanced features (math, tables)",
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
  onOpenGuide: (kind: GuideKind) => void;
  /** Insert the talk starter and open it in the slide workbench. */
  onInsertTalkStarter?: (snippet: string) => void;
};

export function LearnMode({ onClose, onInsert, onOpenGuide, onInsertTalkStarter }: Props) {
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
    } catch {
      // Storage blocked: learned state still applies for this visit.
      void 0;
    }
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

  const useCases = useMemo(() => {
    if (!q.trim()) return USE_CASES;
    const needle = q.toLowerCase();
    return USE_CASES.filter(
      (u) =>
        u.title.toLowerCase().includes(needle) ||
        u.outcome.toLowerCase().includes(needle) ||
        u.steps.some((step) => step.toLowerCase().includes(needle)),
    );
  }, [q]);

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
                type="search"
                aria-label="Search commands and use cases"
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
          <div className="absolute -right-12 -top-12 h-44 w-44 rounded-full bg-primary/15 blur-3xl" />
          <div className="absolute -bottom-16 left-1/3 h-44 w-44 rounded-full bg-emerald-500/10 blur-3xl" />
          <div className="relative">
            <p className="mb-2 text-xs font-medium uppercase tracking-[0.16em] text-primary">
              Interactive guide
            </p>
            <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">
              See the command, the markdown, and the rendered result — all at once.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
              Start from a purpose below and insert a ready-made starter, pick a card to copy it
              straight into your page, or open one of the guides for a full walk-through.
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
                <span>
                  Your progress · {learned.size}/{CARDS.length}
                </span>
                <span>{progress}%</span>
              </div>
              <div
                className="h-1.5 overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-label="Learning progress"
                aria-valuemin={0}
                aria-valuemax={CARDS.length}
                aria-valuenow={learned.size}
              >
                <div
                  className="h-full bg-foreground transition-[width] duration-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Start with a purpose */}
        {useCases.length > 0 && (
          <section aria-labelledby="learn-use-cases-heading" className="mb-10">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="mb-1 text-xs font-medium uppercase tracking-[0.16em] text-primary">
                  Guides by purpose
                </p>
                <h2 id="learn-use-cases-heading" className="text-2xl font-semibold tracking-tight">
                  Start with a purpose
                </h2>
              </div>
              <p className="max-w-sm text-xs leading-5 text-muted-foreground">
                Eight complete starters. Insert one, replace the bracketed parts, and learn the
                syntax by using it.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {useCases.map((useCase) => (
                <article
                  key={useCase.id}
                  className="flex flex-col rounded-2xl border border-primary/25 bg-primary/[0.04] p-4 shadow-soft zet-trans hover:-translate-y-0.5 hover:border-primary/50"
                >
                  <h3 className="text-base font-semibold tracking-tight">{useCase.title}</h3>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{useCase.outcome}</p>
                  <ol className="mt-3 list-decimal space-y-1.5 pl-4 text-xs leading-5">
                    {useCase.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  <details className="mt-3">
                    <summary className="cursor-pointer text-xs font-medium text-primary">
                      Preview starter
                    </summary>
                    <pre className="scroll-clean mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-3 text-[11px] leading-relaxed">
                      <code>{useCase.starter}</code>
                    </pre>
                  </details>
                  <div className="mt-auto pt-4">
                    <button
                      className="w-full rounded-md bg-foreground px-3 py-2 text-xs font-medium text-background hover:opacity-90"
                      onClick={() => onInsert(useCase.starter)}
                      aria-label={`Insert ${useCase.title} starter`}
                    >
                      Insert starter
                    </button>
                    {useCase.id === "talk-slides" && onInsertTalkStarter && (
                      <button
                        className="mt-2 w-full rounded-md border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
                        onClick={() => onInsertTalkStarter(useCase.starter)}
                      >
                        Insert + slide workbench
                      </button>
                    )}
                    <button
                      className="mt-2 w-full rounded-md px-3 py-1.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                      onClick={() => onOpenGuide(useCase.guide)}
                      aria-label={`${useCase.guideLabel} — open guide for ${useCase.title}`}
                    >
                      {useCase.guideLabel} →
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Commands */}
        <div className="mb-4">
          <p className="mb-1 text-xs font-medium uppercase tracking-[0.16em] text-primary">
            Reference
          </p>
          <h2 className="text-2xl font-semibold tracking-tight">Commands by topic</h2>
        </div>

        {/* Mobile search */}
        <div className="mb-3 block sm:hidden">
          <input
            type="search"
            aria-label="Search commands and use cases"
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
              aria-pressed={group === g}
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
                    <h3 className="text-base font-semibold tracking-tight">{card.title}</h3>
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
                    aria-label={`Insert ${card.title} example`}
                  >
                    Insert
                  </button>
                  <button
                    className="rounded-md border border-border px-3 py-2 text-xs hover:bg-muted"
                    onClick={() => navigator.clipboard.writeText(card.snippet)}
                    aria-label={`Copy ${card.title} example`}
                  >
                    Copy
                  </button>
                  <button
                    onClick={() => toggleLearned(card.title)}
                    aria-pressed={done}
                    aria-label={
                      done ? `Mark ${card.title} unlearned` : `Mark ${card.title} learned`
                    }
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
