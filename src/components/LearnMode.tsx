import { useMemo, useState } from "react";
import { MarkdownPreview, DEFAULT_FEATURES } from "./MarkdownPreview";

type LearnCard = {
  group: "basics" | "structure" | "advanced";
  title: string;
  command: string;
  snippet: string;
  note: string;
};

const CARDS: LearnCard[] = [
  { group: "basics", title: "Headings", command: "# ## ###", snippet: "# Page title\n## Section\n### Detail", note: "Create hierarchy and presentation slides." },
  { group: "basics", title: "Emphasis", command: "**bold** *italic*", snippet: "Make it **bold**, *italic*, or ~~removed~~.", note: "Works inline with normal text." },
  { group: "basics", title: "Inline code", command: "`code`", snippet: "Use `const value = 42` inside a sentence.", note: "Single backticks stay inline." },
  { group: "structure", title: "Tasks", command: "- [ ]", snippet: "- [x] Draft\n- [ ] Review\n- [ ] Publish", note: "Great for meeting notes and checklists." },
  { group: "structure", title: "Tables", command: "| a | b |", snippet: "| Feature | Status |\n|---|---|\n| PDF export | ready |\n| Collaboration | live |", note: "Powered by GitHub-flavoured markdown." },
  { group: "structure", title: "Slides", command: "---", snippet: "# Opening\n\nOne idea.\n\n---\n\n# Next slide\n\nAnother idea.", note: "Separate presentation slides with a rule." },
  { group: "advanced", title: "Math", command: "$...$", snippet: "Inline $E = mc^2$\n\n$$\n\\int_0^1 x\\,dx = \\tfrac12\n$$", note: "LaTeX rendering with KaTeX." },
  { group: "advanced", title: "Python", command: "```python", snippet: "```python\nimport math\nprint(math.pi)\n```", note: "Runnable blocks execute in the browser." },
  { group: "advanced", title: "Mermaid", command: "```mermaid", snippet: "```mermaid\nflowchart LR\n  Idea --> Draft --> Share\n```", note: "Flowcharts, sequences and more." },
];

type Props = {
  onClose: () => void;
  onInsert: (snippet: string) => void;
  onOpenGuide: (kind: "beginner" | "advanced" | "cheatsheet") => void;
};

export function LearnMode({ onClose, onInsert, onOpenGuide }: Props) {
  const [group, setGroup] = useState<LearnCard["group"]>("basics");
  const cards = useMemo(() => CARDS.filter((c) => c.group === group), [group]);

  return (
    <section className="fixed inset-0 z-[65] overflow-y-auto bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-surface/90 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold tracking-tight">Learn zettel</div>
            <div className="text-[11px] text-muted-foreground">Markdown, diagrams, math, code, images and presentations</div>
          </div>
          <button className="rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background hover:opacity-90" onClick={onClose}>Back to writing</button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        <div className="learn-hero mb-6 rounded-2xl border border-border bg-surface p-5 sm:p-7">
          <p className="mb-2 text-xs font-medium uppercase tracking-[0.14em] text-primary">Interactive guide</p>
          <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">Learn by seeing the command, the markdown, and the result together.</h1>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="rounded-md bg-foreground px-3 py-2 text-xs font-medium text-background" onClick={() => onOpenGuide("beginner")}>Open beginner guide</button>
            <button className="rounded-md border border-border px-3 py-2 text-xs hover:bg-muted" onClick={() => onOpenGuide("advanced")}>Advanced features</button>
            <button className="rounded-md border border-border px-3 py-2 text-xs hover:bg-muted" onClick={() => onOpenGuide("cheatsheet")}>Cheatsheet</button>
          </div>
        </div>

        <div className="mb-4 flex gap-1 rounded-xl bg-muted p-1 text-xs sm:w-fit">
          {(["basics", "structure", "advanced"] as const).map((g) => (
            <button key={g} onClick={() => setGroup(g)} className={`rounded-lg px-3 py-1.5 capitalize ${group === g ? "bg-background shadow-soft" : "text-muted-foreground hover:text-foreground"}`}>{g}</button>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {cards.map((card) => (
            <article key={card.title} className="rounded-2xl border border-border bg-surface p-4 shadow-soft">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold tracking-tight">{card.title}</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">{card.note}</p>
                </div>
                <code className="rounded-md bg-muted px-2 py-1 font-mono text-[11px] text-muted-foreground">{card.command}</code>
              </div>
              <pre className="scroll-clean mb-3 overflow-x-auto rounded-lg bg-muted p-3 text-xs leading-relaxed"><code>{card.snippet}</code></pre>
              <div className="learn-preview mb-3 rounded-lg border border-border bg-background p-3">
                <MarkdownPreview source={card.snippet} features={DEFAULT_FEATURES} />
              </div>
              <button className="w-full rounded-md bg-foreground px-3 py-2 text-xs font-medium text-background hover:opacity-90" onClick={() => onInsert(card.snippet)}>Insert into page</button>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}