import { useEffect, useRef, useState } from "react";

// Product page (first visit / logo). Phase C rebuilds this as its
// own route; for now it stays as it was, except that "Start
// writing" creates a new note and can no longer overwrite one.

export function WelcomeScreen({ onClose, onNew, onLearn, onOpen, onPresent }: { onClose: () => void; onNew: () => void; onLearn: () => void; onOpen: () => void; onPresent: () => void }) {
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
