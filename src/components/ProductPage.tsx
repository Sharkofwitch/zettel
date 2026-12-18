import { useEffect, useRef, useState, type ReactNode } from "react";
import { Editor } from "./Editor";
import { LibraryPanel } from "./LibraryPanel";
import { MarkdownPreview, DEFAULT_FEATURES } from "./MarkdownPreview";
import { ScaledSlide } from "./PresentationMode";
import type { Note } from "@/lib/notes";

// The product page, at its own route (/product) so it can be shared
// and indexed. The hero is the product: every plate below is a real
// app component rendering real markdown — the editor with its
// backdrop highlighting, the library panel, the preview pipeline
// (maths, diagrams, code), and the presenter's scaled slide — not a
// drawing of one. The hero editor is live: type in it, and "Start
// writing" carries those words into a new note.
//
// Motion is pinned scenes over native document scroll (see .pp-* in
// styles.css): one rAF-throttled listener writes --p per scene and
// CSS turns it into transform/opacity. Scrolling never re-renders
// React, nothing hijacks the scroll, staged plates are inert so
// wheel and touch always reach the page, and reduced-motion readers
// get the same story standing still.

const HERO_TEXT = `# On quiet tools

A page should hold a thought the way a plate holds a photograph — nothing in front of it, everything in service of it.

Math sits in the same line: $E = mc^2$. So does code: \`x = 42\`.

---
## Less interface.
More page.`;

const FOCUS_TEXT = `# Writing in quiet

The morning draft begins before the house wakes. Sentences arrive slowly, and the page does not hurry them.

The paragraph you are in stays lit. Everything around it steps back — not deleted, not hidden, just quieter — so the eye rests where the hand is.

And the line you write on holds the middle of the screen, the way a typewriter carriage once did. The page moves; you stay.

That is the whole trick. Less interface, more page.`;

const LIBRARY_NOTES: Note[] = [
  {
    id: "pp-1", name: "on-quiet-tools.md", createdAt: 1735689600000, updatedAt: 1767225600000,
    text: "# On quiet tools\n\nA page should hold a thought the way a plate holds a photograph. See [[Field notes]] and [[Reading list]]. #essay #tools",
  },
  {
    id: "pp-2", name: "field-notes.md", createdAt: 1735689600000, updatedAt: 1767139200000,
    text: "# Field notes\n\nLight over the viaduct, 7:40. The argument from [[On quiet tools]] holds outdoors too. #photo",
  },
  {
    id: "pp-3", name: "reading-list.md", createdAt: 1735689600000, updatedAt: 1767052800000,
    text: "# Reading list\n\n- Essays on attention\n- A history of the notebook\n- [[On quiet tools]], again #reading",
  },
  {
    id: "pp-4", name: "talk.md", createdAt: 1735689600000, updatedAt: 1766966400000,
    text: "# Talk — one text, two stages\n\nWrite the document. Present the document. #talk",
  },
  {
    id: "pp-5", name: "problem-set.md", createdAt: 1735689600000, updatedAt: 1766880000000,
    text: "# Problem set\n\nProve that the sum of the first n integers is n(n+1)/2. #math",
  },
];

const MATH_CARD = `## Math, set like print

$$
\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}
$$

Inline, too: $E = mc^2$, $\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}$, and a footnote[^1] that collects itself at the end of the page.

[^1]: Like this one.`;

const DIAGRAM_CARD = `## Diagrams from text

\`\`\`mermaid
flowchart LR
  A[Write] --> B{Render}
  B -->|markdown| C[Page]
  B -->|latex| D[Math]
  B -->|dashes + Present| E[Slides]
\`\`\`

A few lines in, a flowchart out — in the note, on the slide, in the export.`;

const CODE_CARD = `## Code, highlighted

\`\`\`ts
type Zettel<T> = { id: string; body: T };

const note: Zettel<string> = {
  id: "a1",
  body: "hello",
};
\`\`\`

Python blocks can run in the browser, output inline.`;

const TABLE_CARD = `## Tables, tasks, ==the point==

| Stage | Tool |
|---|---|
| Write | this page |
| Present | the same page |

- [x] Draft the talk
- [ ] Press Present

> Less interface. More page.`;

const SLIDE_MAIN = `## Less interface.
## More page.

One text, written like a document — presented like slides.`;

const SLIDE_THUMBS = [
  `# One text.\n\nWritten once.`,
  `## Math, set beautifully\n\n$$\\int e^{-x^2}\\,dx = \\sqrt{\\pi}$$`,
  `## Then the slides.\n\nThree dashes. That is the transition.`,
];

function markWelcomed() {
  try {
    localStorage.setItem("zet.tel:welcomed", "1");
  } catch {
    /* private mode: the editor still opens, it may just greet again */
  }
}

function StartWriting({ large = false }: { large?: boolean }) {
  return (
    <a
      href="/?intent=new"
      className={`inline-flex items-center justify-center rounded-full bg-foreground font-medium text-background shadow-pop transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary ${
        large ? "px-9 py-4 text-base" : "px-7 py-3 text-sm"
      }`}
    >
      Start writing
    </a>
  );
}

/** A staged plate: real components, but inert and pointer-transparent
 *  so scrolling over it always scrolls the page. The scene copy next
 *  to it carries the meaning for assistive technology. */
function Stage({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      ref={(el) => {
        if (el) (el as HTMLElement & { inert: boolean }).inert = true;
      }}
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      {children}
    </div>
  );
}

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-primary">{children}</p>
  );
}

/** The hero plate: the real editor beside the real preview, live.
 *  Its own component so typing re-renders this plate only, never the
 *  scenes below. Words typed here are carried into the new note. */
function HeroPlate() {
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(HERO_TEXT);
  const textRef = useRef(HERO_TEXT);
  const storeDraft = (value: string) => {
    try {
      // Consumed once by "Start writing" in the editor route.
      // Session-scoped: it never becomes a stored note until the
      // reader asks for one. Stored verbatim — line breaks included.
      sessionStorage.setItem("zet.tel:product-draft", value);
    } catch {
      /* the plate still works; the note just starts blank */
    }
  };
  const onChange = (value: string) => {
    textRef.current = value;
    setText(value);
    storeDraft(value);
  };
  // Flush once more when any "Start writing" is clicked, so words
  // appended at the very end travel exactly as typed.
  useEffect(() => {
    const flush = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.('a[href="/?intent=new"]');
      if (a) storeDraft(textRef.current);
    };
    document.addEventListener("click", flush, true);
    return () => document.removeEventListener("click", flush, true);
  }, []);
  return (
      <div
        className="pp-anim sheet mx-auto mt-8 w-full max-w-5xl flex-1 overflow-hidden rounded-t-[28px] border border-b-0 border-border shadow-pop sm:mt-10"
        style={{
          transform:
            "translateY(calc((1 - var(--p)) * 10svh)) scale(calc(0.94 + var(--p) * 0.06))",
          transformOrigin: "50% 100%",
        }}
      >
        <div className="flex items-center gap-2 border-b border-border/60 px-4 py-3 sm:px-5" aria-hidden="true">
          <span className="font-serif text-[15px] font-semibold">zet-tel</span>
          <span className="hidden text-[11.5px] text-muted-foreground sm:inline">on-quiet-tools.md</span>
          <span className="mx-auto hidden items-center gap-0.5 rounded-full bg-muted/60 p-0.5 text-[10.5px] sm:flex">
            {["Write", "Split", "Read", "Live"].map((m) => (
              <span
                key={m}
                className={`rounded-full px-2.5 py-0.5 ${m === "Split" ? "bg-background shadow-soft" : "text-muted-foreground"}`}
              >
                {m}
              </span>
            ))}
          </span>
          <span className="ml-auto text-[11.5px] font-medium text-foreground/85 sm:ml-0">Present</span>
        </div>
        <div className="grid h-[calc(100%-49px)] md:grid-cols-2">
          <div className="min-h-0 px-5 py-2 sm:px-7">
            <Editor
              value={text}
              onChange={onChange}
              textareaRef={editorRef}
              fontSize={15}
              serif
              focus={false}
              focusSentence={false}
              typewriter={false}
              styleCheck={false}
              embedded
              placeholder="Begin your zettel…"
            />
          </div>
          <Stage className="hidden min-h-0 overflow-hidden border-l border-border/60 px-7 py-5 md:block">
            <div className="[&_.prose-zet]:text-[15.5px]">
              <MarkdownPreview source={text} />
            </div>
          </Stage>
        </div>
      </div>
  );
}

export function ProductPage() {
  const rootRef = useRef<HTMLElement>(null);
  const focusEditorRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) e.target.classList.add("zet-in");
        }),
      { threshold: 0.08, rootMargin: "0px 0px -6% 0px" },
    );
    root.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));
    const revealFallback = window.setTimeout(
      () => root.querySelectorAll("[data-reveal]").forEach((el) => el.classList.add("zet-in")),
      2600,
    );

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return () => {
        io.disconnect();
        window.clearTimeout(revealFallback);
      };
    }

    const scenes = [...root.querySelectorAll<HTMLElement>("[data-pp-scene]")];
    const track = root.querySelector<HTMLElement>("[data-pp-track]");
    let raf = 0;

    const measure = () => {
      if (track) {
        // The stage around the track carries the side padding, so
        // measure it: at p=1 the last card rests one padding from
        // the right edge.
        const stage = track.parentElement;
        const travel = Math.max(0, (stage?.scrollWidth ?? track.scrollWidth) - window.innerWidth);
        track.closest<HTMLElement>("[data-pp-scene]")?.style.setProperty("--travel", `${travel}px`);
      }
    };
    const update = () => {
      raf = 0;
      const vh = window.innerHeight;
      for (const scene of scenes) {
        const rect = scene.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > vh) {
          scene.style.setProperty("--p", rect.bottom < 0 ? "1" : "0");
          continue;
        }
        const total = Math.max(1, rect.height - vh);
        // At or above the scene top the progress is exactly 0 —
        // the hero is fully opaque there, never a leftover fade.
        const p = rect.top >= 0 ? 0 : Math.min(1, Math.max(0, -rect.top / total));
        scene.style.setProperty("--p", p.toFixed(4));
      }
    };
    // Synchronous, not rAF-coalesced: a fast return to the top
    // could leave --p at a mid-scene value when the coalesced
    // frame was dropped, and the hero stayed washed out.
    const onScroll = () => update();
    const onResize = () => {
      measure();
      onScroll();
    };
    // --p must never stick at a mid-scene value: the hero stayed
    // washed out after scrolling back up and after reload (scroll
    // restoration lands mid-scene, and a lone rAF update can be
    // coalesced away). Recompute on scrollend, pageshow, load,
    // visibility return and visual-viewport changes too, and run
    // the first update after layout settles.
    const settle = () => { measure(); update(); };
    measure();
    update();
    requestAnimationFrame(() => requestAnimationFrame(settle));
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("scrollend", settle);
    window.addEventListener("pageshow", settle);
    window.addEventListener("load", settle);
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", settle);
    window.visualViewport?.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("scroll", onScroll);
    return () => {
      io.disconnect();
      window.clearTimeout(revealFallback);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("scrollend", settle);
      window.removeEventListener("pageshow", settle);
      window.removeEventListener("load", settle);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", settle);
      window.visualViewport?.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);


  return (
    <main ref={rootRef} className="bg-background text-foreground">
      {/* Floating glass nav — the one dominant action, always in reach */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-40 px-3 pt-3">
        <nav
          aria-label="Product page"
          className="sheet pointer-events-auto mx-auto flex h-12 max-w-5xl items-center gap-2 rounded-full border border-border py-1.5 pl-5 pr-1.5 sm:gap-4"
        >
          <span className="font-serif text-[17px] font-semibold tracking-tight">zet-tel</span>
          <span className="hidden text-[10px] uppercase tracking-[0.18em] text-muted-foreground md:inline">
            a single page
          </span>
          {/* Section links only: one dominant call to action on the
              page (the hero's, repeated at the finale), never a
              second filled button competing from the nav. */}
          <span className="ml-auto hidden items-center gap-4 text-[12.5px] text-muted-foreground sm:flex">
            <a href="#write" className="transition hover:text-foreground">Write</a>
            <a href="#library" className="transition hover:text-foreground">Library</a>
            <a href="#present" className="transition hover:text-foreground">Present</a>
          </span>
        </nav>
      </div>

      {/* ── Hero: one text, the real editor ─────────────────────── */}
      <section data-pp-scene className="pp-pin h-[168svh]" aria-label="Introduction">
        <div className="pp-sticky flex flex-col px-5 pt-24 sm:pt-28">
          {/* Hero text never fades: scroll-linked opacity left it
              pale after scrolling to the end and back, and after
              reload at the top. The plate below carries the
              motion; the words stay fully readable. */}
          <div className="mx-auto max-w-5xl text-center">
            <Eyebrow>Write · Present · Publish</Eyebrow>
            <h1 className="mt-4 font-serif text-[3.6rem] font-semibold leading-[0.98] tracking-tight sm:text-[7rem]">
              One text.
            </h1>
            <p className="mx-auto mt-5 max-w-md text-balance text-[15px] leading-6 text-muted-foreground">
              Calm notes with a serious writing surface. A document, then the
              slides — free in your browser, no account.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
              <StartWriting />
              <a
                href="/?intent=present"
                className="rounded-full px-4 py-3 text-sm font-medium text-muted-foreground transition hover:text-foreground"
              >
                See it present
              </a>
            </div>
            <p className="mt-4 text-[11.5px] text-muted-foreground">
              The plate below is the real editor. Type in it.
            </p>
          </div>

          <HeroPlate />
        </div>
      </section>

      {/* ── Focus + typewriter ──────────────────────────────────── */}
      <section id="write" data-pp-scene className="pp-pin h-[178svh]" aria-label="Focus and typewriter">
        <div className="pp-sticky flex items-center px-5 pb-14 pt-24">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
            <div>
              <Eyebrow>Focus · Typewriter</Eyebrow>
              <h2 className="mt-4 font-serif text-[2.8rem] font-semibold leading-[1.02] tracking-tight sm:text-6xl">
                Write in quiet.
              </h2>
              <div className="relative mt-6 h-28 max-w-md text-[15px] leading-6 text-muted-foreground sm:h-24">
                <p
                  className="pp-anim pp-caption"
                  style={{ opacity: "calc(1 - clamp(0, calc((var(--p) - 0.42) * 5), 1))" }}
                >
                  Focus dims every paragraph except the one holding your caret —
                  or every sentence except the current one. The chrome steps away.
                </p>
                <p
                  className="pp-anim pp-caption"
                  style={{
                    opacity: "clamp(0, calc((var(--p) - 0.52) * 5), 1)",
                    transform: "translateY(calc((1 - clamp(0, calc((var(--p) - 0.52) * 5), 1)) * 14px))",
                  }}
                >
                  Typewriter keeps the line you write on in the middle of the
                  screen. The page moves; you stay. Both combine, in Write and Live.
                </p>
              </div>
            </div>
            <Stage
              className="pp-anim sheet h-[46svh] overflow-hidden rounded-[28px] border border-border shadow-pop lg:h-[64svh]"
            >
              <div
                className="pp-anim h-full px-6 sm:px-10"
                style={{ transform: "scale(calc(1.05 - var(--p) * 0.05))", transformOrigin: "50% 50%" }}
              >
                <Editor
                  value={FOCUS_TEXT}
                  onChange={() => {}}
                  textareaRef={focusEditorRef}
                  fontSize={17}
                  serif
                  focus
                  focusSentence={false}
                  typewriter
                  styleCheck={false}
                  embedded
                  readOnly
                  initialCaret={FOCUS_TEXT.indexOf("The paragraph you are in") + 24}
                />
              </div>
            </Stage>
          </div>
        </div>
      </section>

      {/* ── Library + links ─────────────────────────────────────── */}
      <section id="library" data-pp-scene className="pp-pin h-[168svh]" aria-label="Note library">
        <div className="pp-sticky flex flex-col justify-center px-5 pb-14 pt-24">
          <div
            className="pp-anim mx-auto w-full max-w-6xl"
            style={{ transform: "translateX(calc((0.5 - var(--p)) * 36px))" }}
          >
            <Eyebrow>Library · Links · Tags</Eyebrow>
            <h2 className="mt-4 max-w-2xl font-serif text-[2.8rem] font-semibold leading-[1.02] tracking-tight sm:text-6xl">
              Every note. One library.
            </h2>
            <p className="mt-5 max-w-md text-[15px] leading-6 text-muted-foreground">
              Many notes, full-text search with replace, an outline that follows
              you, <span className="text-foreground">[[links]]</span> with backlinks
              and <span className="text-foreground">#tags</span>. ⌘K jumps anywhere.
            </p>
          </div>
          <Stage
            className="pp-anim sheet mx-auto mt-9 grid h-[48svh] w-full max-w-6xl overflow-hidden rounded-[28px] border border-border shadow-pop md:h-[54svh] md:grid-cols-[300px_minmax(0,1fr)]"
          >
            <div
              className="pp-anim min-h-0 border-border/60 md:border-r"
              style={{ transform: "translateX(calc((var(--p) - 0.5) * -28px))" }}
            >
              <LibraryPanel
                notes={LIBRARY_NOTES}
                activeId="pp-1"
                onOpen={() => {}}
                onNew={() => {}}
                onDelete={() => {}}
                onJumpHeading={() => {}}
              />
            </div>
            <div className="min-h-0 overflow-hidden px-6 py-6 max-md:hidden sm:px-10 [&_.prose-zet]:text-[16px]">
              <div className="pp-anim" style={{ transform: "translateY(calc((0.5 - var(--p)) * 44px))" }}>
                <MarkdownPreview source={LIBRARY_NOTES[0].text + "\n\n> A page should hold a thought the way a plate holds a photograph — nothing in front of it, everything in service of it."} />
              </div>
            </div>
          </Stage>
        </div>
      </section>

      {/* ── Horizontal: math, diagrams, code, tables ────────────── */}
      <section data-pp-scene className="pp-pin h-[262svh]" aria-label="Maths, diagrams and code">
        <div className="pp-sticky flex flex-col justify-center pb-14 pt-24">
          <div className="mx-auto w-full max-w-6xl px-5">
            <Eyebrow>In the same text</Eyebrow>
            <h2 className="mt-4 font-serif text-[2.8rem] font-semibold leading-[1.02] tracking-tight sm:text-6xl">
              Math. Diagrams. Code.
            </h2>
            <div
              className="pp-anim gold-line mt-7"
              style={{ width: 168, transform: "scaleX(var(--p))", transformOrigin: "0 50%" }}
              aria-hidden="true"
            />
          </div>
          <div className="pp-hscroll mt-9 overflow-visible">
            <Stage
              className="pp-track flex w-max gap-5 px-[6vw]"
            >
              <div
                data-pp-track
                className="pp-anim flex w-max gap-5"
                style={{ transform: "translateX(calc(var(--p) * var(--travel) * -1))" }}
              >
                {[
                  { label: "LaTeX", body: MATH_CARD },
                  { label: "Diagrams", body: DIAGRAM_CARD },
                  { label: "Code", body: CODE_CARD },
                  { label: "Tables · tasks", body: TABLE_CARD },
                ].map((card) => (
                  <article
                    key={card.label}
                    className="sheet h-[54svh] w-[min(80vw,540px)] shrink-0 overflow-hidden rounded-[28px] border border-border p-6 shadow-pop sm:p-8"
                  >
                    <p className="text-[10.5px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                      {card.label}
                    </p>
                    <div className="mt-3 [&_.prose-zet]:text-[15px] [&_.prose-zet_h2]:mt-1">
                      <MarkdownPreview source={card.body} />
                    </div>
                  </article>
                ))}
              </div>
            </Stage>
          </div>
          <p className="mx-auto mt-8 w-full max-w-6xl px-5 text-[13px] text-muted-foreground">
            Footnotes, highlights, tickable tasks — plain markdown, set like print.
            Raw HTML in a note is shown as text, never run.
          </p>
        </div>
      </section>

      {/* ── Present ─────────────────────────────────────────────── */}
      <section id="present" data-pp-scene className="pp-pin h-[188svh]" aria-label="Presenting">
        <div className="pp-sticky flex flex-col items-center justify-center px-5 pb-14 pt-24 text-center">
          <Eyebrow>Present</Eyebrow>
          <h2 className="mt-4 font-serif text-[2.8rem] font-semibold leading-[1.02] tracking-tight sm:text-6xl">
            Then the slides.
          </h2>
          {/* w-full matters: the captions are absolutely positioned,
              so without an explicit width this box shrank to its
              narrowest word and the intro set one word per line. */}
          <div className="relative mx-auto mt-5 h-14 w-full max-w-xl text-center text-[15px] leading-6 text-muted-foreground">
            <p
              className="pp-anim pp-caption"
              style={{ opacity: "calc(1 - clamp(0, calc((var(--p) - 0.45) * 5), 1))" }}
            >
              A line of three dashes starts a new slide. Nothing to convert,
              nothing to rebuild.
            </p>
            <p
              className="pp-anim pp-caption"
              style={{ opacity: "clamp(0, calc((var(--p) - 0.55) * 5), 1)" }}
            >
              Speaker notes, a timer with a target, laser and ink, an overview —
              and an editable .pptx when you need one.
            </p>
          </div>
          <Stage
            className="pp-anim relative mt-7 aspect-video w-full max-w-4xl overflow-hidden rounded-[28px] border border-border bg-surface text-left shadow-pop"
          >
            <div
              className="pp-anim absolute inset-0"
              style={{
                transform:
                  "translateY(calc((1 - var(--p)) * 5svh)) scale(calc(0.86 + var(--p) * 0.14))",
              }}
            >
              <ScaledSlide body={SLIDE_MAIN} features={DEFAULT_FEATURES} />
            </div>
          </Stage>
          <Stage
            className="pp-anim mt-5 flex w-full max-w-4xl gap-3"
          >
            <div
              className="pp-anim flex w-full gap-3"
              style={{
                opacity: "clamp(0, calc((var(--p) - 0.58) * 4), 1)",
                transform: "translateY(calc((1 - clamp(0, calc((var(--p) - 0.58) * 4), 1)) * 22px))",
              }}
            >
              {SLIDE_THUMBS.map((body, i) => (
                <div
                  key={i}
                  className="relative aspect-video flex-1 overflow-hidden rounded-2xl border border-border bg-surface text-left shadow-soft"
                >
                  <ScaledSlide body={body} features={DEFAULT_FEATURES} thumb />
                </div>
              ))}
            </div>
          </Stage>
        </div>
      </section>

      {/* ── Export, share, privacy ──────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-5 py-20 sm:py-24" aria-label="Export, sharing and privacy">
        <Eyebrow>Export · Share</Eyebrow>
        <h2 data-reveal className="zet-reveal mt-4 font-serif text-[2.8rem] font-semibold leading-[1.02] tracking-tight sm:text-6xl">
          Leave in any format.
        </h2>
        <div className="mt-12">
          {[
            ["Print / PDF", "A typeset A4 layout through the print dialog — images and diagrams embedded."],
            [".pptx", "Editable slides from the same text; speaker notes, tables and images come along."],
            ["HTML", "One web page with images and diagrams embedded. Math styling loads from a CDN."],
            ["Markdown", "Plain .md for git and other tools, embedded images as data URLs."],
            ["Bundle", "Every note, image, setting and snapshot in one file — the whole workspace, portable."],
            ["Share link", "A URL that carries the note's text itself. Images stay behind, and opening a link never overwrites the reader's notes."],
            ["Room", "Write together through a relayed shared text: anyone with the link can write, and the last writer wins."],
          ].map(([title, desc], i) => (
            <div
              key={title}
              data-reveal
              className={`zet-reveal grid gap-1 py-5 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-8 ${i > 0 ? "border-t border-border/60" : ""}`}
            >
              <h3 className="font-serif text-xl font-semibold">{title}</h3>
              <p className="max-w-xl text-[14.5px] leading-6 text-muted-foreground">{desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-20 text-center sm:mt-24">
          <div data-reveal className="zet-reveal gold-line mx-auto" />
          <h2 data-reveal className="zet-reveal mx-auto mt-8 max-w-3xl text-balance font-serif text-[2.6rem] font-semibold leading-[1.05] tracking-tight sm:text-6xl">
            Your words stay on this device.
          </h2>
          <p data-reveal className="zet-reveal mx-auto mt-6 max-w-xl text-balance text-[15px] leading-6 text-muted-foreground">
            No account, no upload: notes live in this browser and autosave as you
            type. Nothing leaves unless you share a link, export a file, or open
            a room — and a shared link cannot run script in the reader's browser.
          </p>
        </div>
      </section>

      {/* ── Finale ──────────────────────────────────────────────── */}
      <section className="px-5 pb-20 pt-2 text-center" aria-label="Start">
        <h2 data-reveal className="zet-reveal font-serif text-[3rem] font-semibold leading-[1.02] tracking-tight sm:text-7xl">
          Less interface.
          <br />
          <span className="text-muted-foreground">More page.</span>
        </h2>
        <div data-reveal className="zet-reveal mt-10 flex flex-wrap items-center justify-center gap-2">
          <StartWriting large />
          <a
            href="/"
            onClick={markWelcomed}
            className="rounded-full px-5 py-4 text-sm font-medium text-muted-foreground transition hover:text-foreground"
          >
            Open the editor
          </a>
        </div>
        <p className="mt-8 text-[12.5px] text-muted-foreground">
          Free · no account · light like paper, dark like evening ·{" "}
          <a href="/?intent=learn" className="font-medium text-primary underline-offset-4 hover:underline">
            learn markdown in the app
          </a>
        </p>
        <p className="mt-14 text-[11px] uppercase tracking-[0.18em] text-muted-foreground/70">
          zet-tel — a single page
        </p>
      </section>
    </main>
  );
}
