import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Editor } from "./Editor";
import { LibraryPanel } from "./LibraryPanel";
import { MarkdownPreview, DEFAULT_FEATURES } from "./MarkdownPreview";
import { ScaledSlide } from "./PresentationMode";
import { splitSlides } from "@/lib/slides";
import type { Note } from "@/lib/notes";

// The product page, at its own route (/product) so it can be shared
// and indexed. The story is writing first: start with what you want
// to say, leave the slides to the text. Every plate is a real app
// component rendering real markdown — the hero editor is live, and
// the slides beside it are derived from the same words, in sync.
//
// Motion is pinned chapters over native document scroll. One rAF
// loop smooths each scene's progress (lerp) and writes it as --p;
// every movement is a keyframe window over that smoothed value —
// arrive, rest, one event, leave. Nothing hijacks the scroll,
// staged plates are inert, the hero words never fade, and
// reduced-motion readers get the same story standing still.

const HERO_TEXT = `# On quiet tools

A page should hold a thought the way a plate holds a photograph.

---

## Then the slides

- Write the document
- The slides follow
- Three dashes, that is the transition`;

const FOCUS_PARAS = [
  "The morning draft begins before the house wakes. Sentences arrive slowly, and the page does not hurry them.",
  "The paragraph you are in stays lit. Everything around it steps back — not deleted, not hidden, just quieter — so the eye rests where the hand is.",
  "And the line you write on holds the middle of the screen, the way a typewriter carriage once did. The page moves; you stay.",
  "That is the whole trick. A quiet page, and the words on it.",
];

const LIBRARY_NOTES: Note[] = [
  {
    id: "pp-1",
    name: "on-quiet-tools.md",
    createdAt: 1735689600000,
    updatedAt: 1767225600000,
    text: "# On quiet tools\n\nA page should hold a thought the way a plate holds a photograph. See [[Field notes]] and [[Reading list]]. #essay #tools",
  },
  {
    id: "pp-2",
    name: "field-notes.md",
    createdAt: 1735689600000,
    updatedAt: 1767139200000,
    text: "# Field notes\n\nLight over the viaduct, 7:40. The argument from [[On quiet tools]] holds outdoors too. #photo",
  },
  {
    id: "pp-3",
    name: "reading-list.md",
    createdAt: 1735689600000,
    updatedAt: 1767052800000,
    text: "# Reading list\n\n- Essays on attention\n- A history of the notebook\n- [[On quiet tools]], again #reading",
  },
  {
    id: "pp-4",
    name: "talk.md",
    createdAt: 1735689600000,
    updatedAt: 1766966400000,
    text: "# Talk — one text, two stages\n\nWrite the document. Present the document. #talk",
  },
  {
    id: "pp-5",
    name: "problem-set.md",
    createdAt: 1735689600000,
    updatedAt: 1766880000000,
    text: "# Problem set\n\nProve that the sum of the first n integers is n(n+1)/2. #math",
  },
];

const MATH_CARD = `## Math, set like print

$$
\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}
$$

Inline, too: $E = mc^2$ — and a footnote[^1] that collects itself.

[^1]: Like this one.`;

const DIAGRAM_CARD = `## Diagrams from text

\`\`\`mermaid
flowchart LR
  A[Write] --> B{Render}
  B -->|page| C[Read]
  B -->|dashes| D[Slides]
\`\`\`

A few lines in, a flowchart out — in the note, on the slide, in the export.`;

const CODE_CARD = `## Code, and numbers as bars

\`\`\`chart
Writing, 12
Formatting, 3
Presenting, 7
\`\`\`

Code highlights, Python runs, tables become charts.`;

const GRADIENT =
  "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='800'%20height='1000'%3E%3Cdefs%3E%3ClinearGradient%20id='g'%20x1='0'%20y1='0'%20x2='1'%20y2='1'%3E%3Cstop%20offset='0'%20stop-color='%23b08d4f'/%3E%3Cstop%20offset='1'%20stop-color='%234f6b4a'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width='800'%20height='1000'%20fill='url(%23g)'/%3E%3C/svg%3E";

const SLIDE_MAIN = `## An image finds its place

- Drop it on the slide
- The layout makes room
- Your words stay where they were

![Gold and green gradient](${GRADIENT} "Dropped in, laid out")`;

const SLIDE_SECOND = `# Then the slides.

Written once. Presented from the same page.`;

const SLIDE_THUMBS = [
  `# One text.\n\nWritten once.`,
  `## Math, set beautifully\n\n$$\\int e^{-x^2}\\,dx = \\sqrt{\\pi}$$`,
  `## Then the slides.\n\nThree dashes. That is the transition.`,
];

/** Smoothstep window over the smoothed scene progress --p, as a
 *  CSS expression: 0 before a, 1 after b, eased between. Scenes
 *  are choreographed as windows with rest phases between them,
 *  never as linear drift over the whole runway. */
function win(a: number, b: number): string {
  const t = `clamp(0, calc((var(--p) - ${a}) / ${b - a}), 1)`;
  return `calc(${t} * ${t} * (3 - 2 * ${t}))`;
}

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
      className={`inline-flex items-center justify-center rounded-full bg-foreground font-medium text-background shadow-pop zet-trans hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary ${
        large
          ? "min-h-[56px] px-12 py-4 text-base"
          : "min-h-[52px] px-8 py-3.5 text-[15px]"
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

function Eyebrow({ num, children }: { num?: string; children: ReactNode }) {
  return (
    <p className="pp-eyebrow">
      {num && <span className="pp-num" aria-hidden="true">{num}</span>}
      {children}
    </p>
  );
}

/** The hero plate: the markdown script on the left, the slides it
 *  becomes on the right — derived live from the same words, so
 *  typing on the left re-lays-out the right. Its own component, so
 *  typing re-renders this plate only. */
function HeroPlate() {
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(HERO_TEXT);
  const textRef = useRef(HERO_TEXT);
  const slides = useMemo(() => splitSlides(text), [text]);
  const storeDraft = (value: string) => {
    try {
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
  useEffect(() => {
    // A typed hero draft survives reload in this tab: it was
    // stored on every keystroke but never restored.
    try {
      const draft = sessionStorage.getItem("zet.tel:product-draft");
      if (draft && draft !== HERO_TEXT) {
        textRef.current = draft;
        setText(draft);
      }
    } catch { /* private mode: the plate starts from the script */ }
    const flush = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.('a[href="/?intent=new"]');
      if (a) storeDraft(textRef.current);
    };
    document.addEventListener("click", flush, true);
    return () => document.removeEventListener("click", flush, true);
  }, []);
  const arrive = win(0.02, 0.3);
  return (
    <div
      className="pp-anim pp-sheet pp-hero-plate mx-auto mt-5 grid min-h-0 w-full max-w-7xl flex-1 grid-rows-[minmax(0,1fr)_auto] overflow-hidden md:grid-cols-2 md:grid-rows-1"
      style={{
        transform: `translateY(calc((1 - ${arrive}) * 4svh)) scale(calc(0.98 + ${arrive} * 0.02))`,
        transformOrigin: "50% 100%",
      }}
    >
      <div className="min-h-0 overflow-hidden px-6 py-3 sm:px-9">
        <Editor
          value={text}
          onChange={onChange}
          textareaRef={editorRef}
          fontSize={17}
          serif
          focus={false}
          focusSentence={false}
          typewriter={false}
          styleCheck={false}
          embedded
          placeholder="Begin your zettel…"
        />
      </div>
      {/* The stage is a grid with a flexible slide area and a
          fixed thumbnail row: the main slide fits the remaining
          height exactly (pp-fit), thumbnails keep their height,
          nothing is squeezed or clipped. */}
      <Stage className="pp-stage-dark grid h-[38svh] min-h-0 grid-rows-[minmax(0,1fr)_auto] gap-3 px-5 py-4 sm:px-7 sm:py-5 md:h-auto">
        <div className="pp-fit flex min-h-0 items-center">
          <div className="pp-slide-box pp-slide-sheet overflow-hidden rounded-[18px] text-left shadow-pop">
            {slides[0] && (
              <ScaledSlide
                body={slides[0].body}
                classified={slides[0].classified}
                features={DEFAULT_FEATURES}
              />
            )}
          </div>
        </div>
        <div className="hidden h-[15svh] min-h-[104px] shrink-0 items-stretch gap-4 md:flex">
          {slides.slice(1, 2).map((slide, i) => (
            <div
              key={i}
              className="pp-slide-sheet relative aspect-video h-full overflow-hidden rounded-xl text-left shadow-soft"
            >
              <ScaledSlide
                body={slide.body}
                classified={slide.classified}
                features={DEFAULT_FEATURES}
                thumb
              />
            </div>
          ))}
          <div className="flex flex-1 flex-col items-start justify-end gap-1 pb-1 text-[13px] leading-snug text-[#bcae97]">
            <span className="font-serif text-[17px] italic text-[#e8dcc2]">
              Next slide, same text.
            </span>
            <span>
              {slides.length} slide{slides.length === 1 ? "" : "s"} · three dashes between them
            </span>
          </div>
        </div>
      </Stage>
    </div>
  );
}

export function ProductPage() {
  const rootRef = useRef<HTMLElement>(null);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    // First visit, no saved theme: the inline init script should
    // already have applied the system theme before paint; re-assert
    // it here so a missed/blocked init never leaves a half-themed
    // page (cream slide text on a cream sheet) until a toggle.
    try {
      const saved = localStorage.getItem("zet.tel:theme");
      if (!saved || saved === "auto") {
        document.documentElement.classList.toggle(
          "dark",
          window.matchMedia("(prefers-color-scheme: dark)").matches,
        );
      }
    } catch { /* private mode: keep whatever init applied */ }
    document.documentElement.dataset.zetBuild = "2026-12-19-r4-product3";
    setDark(document.documentElement.classList.contains("dark"));
  }, []);
  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("zet.tel:theme", next ? "dark" : "light");
    } catch { /* the toggle still applies for this visit */ }
  };

  // The copy promises ⌘K; on this page it travels to the library
  // chapter at the moment the plate appears.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const el = document.getElementById("library");
        if (!el) return;
        const top = el.getBoundingClientRect().top + window.scrollY;
        const travel = Math.max(0, el.offsetHeight - window.innerHeight);
        window.scrollTo({ top: top + travel * 0.62, behavior: "smooth" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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
    // Fallback only for what is already on screen: revealing the
    // whole page after 2.6s spent every later scene's entrance
    // before the reader arrived there.
    const revealFallback = window.setTimeout(() => {
      root.querySelectorAll("[data-reveal]").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) el.classList.add("zet-in");
      });
    }, 2600);

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return () => {
        io.disconnect();
        window.clearTimeout(revealFallback);
      };
    }

    const scenes = [...root.querySelectorAll<HTMLElement>("[data-pp-scene]")].map(
      (el) => ({ el, target: 0, current: 0 }),
    );
    const track = root.querySelector<HTMLElement>("[data-pp-track]");

    // will-change has a lifecycle: on as a scene approaches, off
    // once it has passed — never permanent on every plate.
    const liveIo = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) =>
          e.target.classList.toggle("pp-live", e.isIntersecting),
        ),
      { rootMargin: "120% 0px 60% 0px" },
    );
    scenes.forEach(({ el }) => liveIo.observe(el));

    const measure = () => {
      if (track) {
        const stage = track.parentElement;
        const travel = Math.max(
          0,
          (stage?.scrollWidth ?? track.scrollWidth) - window.innerWidth,
        );
        track
          .closest<HTMLElement>("[data-pp-scene]")
          ?.style.setProperty("--travel", `${travel}px`);
      }
    };

    let raf = 0;
    let running = false;
    const computeTargets = () => {
      const vh = window.innerHeight;
      for (const scene of scenes) {
        const rect = scene.el.getBoundingClientRect();
        if (rect.bottom < 0) scene.target = 1;
        else if (rect.top >= 0) scene.target = 0;
        else {
          const total = Math.max(1, rect.height - vh);
          scene.target = Math.min(1, Math.max(0, -rect.top / total));
        }
      }
    };
    const loop = () => {
      computeTargets();
      const doc = document.documentElement;
      const max = Math.max(1, doc.scrollHeight - window.innerHeight);
      root.style.setProperty(
        "--page-p",
        Math.min(1, Math.max(0, window.scrollY / max)).toFixed(4),
      );
      let moving = false;
      for (const scene of scenes) {
        const delta = scene.target - scene.current;
        if (Math.abs(delta) > 0.0004) {
          // The raw scroll value never lands in a style: only the
          // smoothed value does, so scenes arrive and rest instead
          // of tracking the thumb nervously.
          scene.current += delta * 0.12;
          moving = true;
        } else {
          scene.current = scene.target;
        }
        scene.el.style.setProperty("--p", scene.current.toFixed(4));
      }
      if (moving) {
        raf = requestAnimationFrame(loop);
      } else {
        running = false;
        raf = 0;
      }
    };
    const kick = () => {
      if (!running) {
        running = true;
        raf = requestAnimationFrame(loop);
      }
    };
    // Settle snaps to the truth: after reload, scroll restoration
    // or a fast return to the top, no scene may sit at a stale
    // mid-value — the hero above all is never left washed out.
    const settle = () => {
      measure();
      computeTargets();
      for (const scene of scenes) {
        scene.current = scene.target;
        scene.el.style.setProperty("--p", scene.current.toFixed(4));
      }
      kick();
    };
    const onResize = () => {
      measure();
      kick();
    };
    measure();
    settle();
    requestAnimationFrame(() => requestAnimationFrame(settle));
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("scrollend", settle);
    window.addEventListener("pageshow", settle);
    window.addEventListener("load", settle);
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", settle);
    window.visualViewport?.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("scroll", kick);
    return () => {
      io.disconnect();
      liveIo.disconnect();
      window.clearTimeout(revealFallback);
      window.removeEventListener("scroll", kick);
      window.removeEventListener("scrollend", settle);
      window.removeEventListener("pageshow", settle);
      window.removeEventListener("load", settle);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", settle);
      window.visualViewport?.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("scroll", kick);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <main ref={rootRef} className="bg-background text-foreground">
      <div className="pp-progress" aria-hidden="true" />
      {/* Floating glass nav — quiet, no competing call to action */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-40 px-3 pt-3">
        <nav
          aria-label="Product page"
          className="sheet pointer-events-auto mx-auto flex h-12 max-w-5xl items-center gap-4 rounded-full border border-border py-1.5 pl-5 pr-5"
        >
          <span className="font-serif text-[17px] font-semibold tracking-tight">zet-tel</span>
          <span className="ml-auto hidden items-center gap-5 text-[13px] text-muted-foreground sm:flex">
            <a href="#write" className="zet-trans hover:text-foreground">Write</a>
            <a href="#library" className="zet-trans hover:text-foreground">Library</a>
            <a href="#present" className="zet-trans hover:text-foreground">Present</a>
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            title={dark ? "Switch to light mode" : "Switch to dark mode"}
            className="ml-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground zet-trans hover:bg-muted hover:text-foreground sm:ml-0"
          >
            {dark ? "☀" : "☾"}
          </button>
        </nav>
      </div>

      {/* ── Hero: two sentences, then the product ───────────────── */}
      <section
        data-pp-scene
        className="pp-pin pp-surface-ivory h-[150svh] sm:h-[168svh]"
        aria-label="Introduction"
      >
        <div className="pp-sticky flex flex-col px-5 pb-5 pt-20 sm:pt-24">
          {/* The hero words never fade: the plate carries the
              motion, the claim stays fully readable. */}
          <div className="mx-auto max-w-7xl text-center">
            <Eyebrow num="01">zet-tel</Eyebrow>
            <h1 className="pp-display pp-display-hero mt-4">
              Start with what you want to say.
              <br />
              <span className="text-muted-foreground">Leave the slides to the text.</span>
            </h1>
            <p className="pp-lead mx-auto mt-3 max-w-xl text-balance">
              Write it like a document. Present it like slides.
              Free in your browser — no account.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
              <StartWriting />
              <p className="text-[13px] text-muted-foreground">
                Free · no account · your words stay on this device.
                Below: the real editor — type in it.
              </p>
            </div>
          </div>
          <HeroPlate />
        </div>
      </section>

      {/* ── Focus: the page becomes a sheet ─────────────────────── */}
      <section
        id="write"
        data-pp-scene
        className="pp-pin pp-surface-sheet h-[150svh] sm:h-[175svh]"
        aria-label="Focus and typewriter"
      >
        <div className="pp-sticky flex items-center px-5 pb-10 pt-28">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
            <div>
              <Eyebrow num="02">Focus</Eyebrow>
              <h2 className="pp-h2 mt-4">Write in quiet.</h2>
              <div className="relative mt-6 max-w-md">
                <p className="sr-only">
                  Everything dims except the paragraph you are in. The line
                  you write on holds the middle. The page moves; you stay.
                </p>
                <p
                  aria-hidden="true"
                  className="pp-anim pp-lead pp-caption"
                  style={{ opacity: `calc(1 - ${win(0.44, 0.54)})` }}
                >
                  Everything dims except the paragraph you are in.
                </p>
                <p
                  aria-hidden="true"
                  className="pp-anim pp-lead pp-caption"
                  style={{
                    opacity: win(0.54, 0.64),
                    transform: `translateY(calc((1 - ${win(0.54, 0.64)}) * 14px))`,
                  }}
                >
                  The line you write on holds the middle. The page moves; you stay.
                </p>
                {/* Reserve the caption height without fixing it:
                    the longer caption, invisible, sets the box. */}
                <p className="pp-lead invisible" aria-hidden="true">
                  The line you write on holds the middle. The page moves; you stay.
                </p>
              </div>
              <p className="pp-spec mt-10 hidden sm:block" aria-hidden="true">1 paragraph, lit.</p>
            </div>
            <Stage className="relative h-[36svh] overflow-hidden sm:h-[52svh] lg:h-[66svh]">
              <div
                className="pp-anim mx-auto max-w-[38rem] px-2 pt-[16svh] font-serif text-[20px] leading-[1.75] lg:text-[21px]"
                style={{
                  transform: `translateY(calc(${win(0.22, 0.78)} * -34svh))`,
                }}
              >
                {FOCUS_PARAS.map((para, i) => {
                  // The lit paragraph travels: each one lights in
                  // its window and dims as the next takes over.
                  const start = 0.16 + i * 0.17;
                  const lit =
                    i === 0
                      ? `calc(1 - ${win(start + 0.14, start + 0.24)})`
                      : i === FOCUS_PARAS.length - 1
                        ? win(start, start + 0.1)
                        : `calc(${win(start, start + 0.1)} * (1 - ${win(start + 0.14, start + 0.24)}))`;
                  return (
                    <p
                      key={i}
                      className="pp-anim mb-[1.6em]"
                      style={{ opacity: `calc(0.22 + ${lit} * 0.78)` }}
                    >
                      {para}
                    </p>
                  );
                })}
              </div>
            </Stage>
          </div>
        </div>
      </section>

      {/* ── Library: two sheets, one event ──────────────────────── */}
      <section
        id="library"
        data-pp-scene
        className="pp-pin pp-surface-ivory h-[145svh] sm:h-[160svh]"
        aria-label="Note library"
      >
        <div className="pp-sticky flex flex-col px-5 pb-6 pt-20 sm:pt-24">
          <div className="mx-auto w-full max-w-6xl shrink-0">
            <Eyebrow num="03">Library</Eyebrow>
            <h2 className="pp-h2 mt-4 max-w-2xl">Every note. One library.</h2>
            <p className="pp-lead mt-3 max-w-xl">
              Notes that link to each other — and find each other again.
            </p>
            <p className="mt-3 text-[13px] font-medium tracking-wide text-muted-foreground">
              Full-text search · [[links]] · #tags · ⌘K
            </p>
          </div>
          <Stage className="mx-auto mt-5 grid min-h-0 w-full max-w-6xl flex-1 grid-rows-[minmax(0,2fr)_minmax(0,3fr)] gap-4 sm:mt-7 md:grid-cols-[320px_minmax(0,1fr)] md:grid-rows-1">
            <div className="pp-sheet pp-lib-sheet relative h-full min-h-0 overflow-hidden">
              <div
                className="pp-anim absolute inset-0"
                style={{ opacity: `calc(1 - ${win(0.38, 0.5)})` }}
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
              <div
                className="pp-anim absolute inset-0"
                style={{ opacity: win(0.38, 0.5) }}
              >
                <LibraryPanel
                  notes={LIBRARY_NOTES}
                  activeId="pp-2"
                  onOpen={() => {}}
                  onNew={() => {}}
                  onDelete={() => {}}
                  onJumpHeading={() => {}}
                />
              </div>
            </div>
            <div className="pp-sheet pp-lib-sheet relative h-full min-h-0 overflow-hidden px-7 py-6 sm:px-10 [&_.prose-zet]:text-[18px]">
              <div
                className="pp-anim absolute inset-x-7 top-7 sm:inset-x-10"
                style={{ opacity: `calc(1 - ${win(0.4, 0.52)})` }}
              >
                <MarkdownPreview
                  source={
                    LIBRARY_NOTES[0].text +
                    "\n\n> A page should hold a thought the way a plate holds a photograph."
                  }
                />
              </div>
              <div
                className="pp-anim absolute inset-x-7 top-7 sm:inset-x-10"
                style={{
                  opacity: win(0.42, 0.54),
                  transform: `translateY(calc((1 - ${win(0.42, 0.54)}) * 16px))`,
                }}
              >
                <MarkdownPreview
                  source={
                    LIBRARY_NOTES[1].text +
                    "\n\nLinked from [[On quiet tools]] — the backlink finds its way home."
                  }
                />
              </div>
            </div>
          </Stage>
          <div
            className="pp-anim pointer-events-none mx-auto mt-4 flex shrink-0 w-full max-w-6xl justify-center sm:justify-end"
            style={{
              opacity: win(0.5, 0.62),
              transform: `translateY(calc((1 - ${win(0.5, 0.62)}) * 18px))`,
            }}
            aria-hidden="true"
          >
            <span className="pp-kbd-plate">
              <kbd>⌘K</kbd> Field notes
              <span className="text-muted-foreground">— found by its words</span>
            </span>
          </div>
        </div>
      </section>

      {/* ── Horizontal: math, diagrams, code ────────────────────── */}
      <section
        data-pp-scene
        className="pp-pin pp-surface-sheet h-[210svh] sm:h-[235svh]"
        aria-label="Maths, diagrams and code"
      >
        <div className="pp-sticky flex flex-col justify-center pb-8 pt-28">
          <div className="mx-auto w-full max-w-6xl px-5">
            <Eyebrow num="04">In the same text</Eyebrow>
            <h2 className="pp-h2 mt-4">Math. Diagrams. Code.</h2>
            <div
              className="pp-anim gold-line mt-8"
              style={{
                width: 168,
                transform: `scaleX(${win(0.05, 0.9)})`,
                transformOrigin: "0 50%",
              }}
              aria-hidden="true"
            />
          </div>
          <div className="pp-hscroll mt-10 overflow-visible">
            <Stage className="pp-track flex w-max gap-6 px-[6vw]">
              <div
                data-pp-track
                className="pp-anim flex w-max gap-6"
                style={{
                  transform: `translateX(calc(${win(0.08, 0.92)} * var(--travel) * -1))`,
                }}
              >
                {[MATH_CARD, DIAGRAM_CARD, CODE_CARD].map((body, i) => (
                  <article
                    key={i}
                    className="pp-sheet h-[64svh] max-h-[640px] w-[min(84vw,560px)] shrink-0 overflow-hidden p-7 sm:p-8"
                  >
                    <p className="pp-card-num mb-5" aria-hidden="true">
                      {String(i + 1).padStart(2, "0")} / 03
                    </p>
                    <div className="[&_.prose-zet]:text-[16px] [&_.prose-zet_h2]:text-[26px] [&_.prose-zet_h2]:mt-0">
                      <MarkdownPreview source={body} />
                    </div>
                  </article>
                ))}
              </div>
            </Stage>
          </div>
          <p className="pp-footnote mx-auto mt-9 w-full max-w-6xl px-5">
            Footnotes and highlights included. Raw HTML is shown as text, never run.
          </p>
        </div>
      </section>

      {/* ── Present: the dark chapter ───────────────────────────── */}
      <section
        id="present"
        data-pp-scene
        className="pp-pin pp-surface-ink h-[165svh] sm:h-[185svh]"
        aria-label="Presenting"
      >
        {/* One column that always fits the viewport: claim,
            caption, the slide fitted to the remaining height,
            thumbnails at a fixed height, the subtitle pill.
            Nothing is pushed below the fold. */}
        <div className="pp-sticky flex flex-col items-center px-5 pb-8 pt-28 text-center">
          <Eyebrow num="05">Present</Eyebrow>
          <h2 className="pp-h2 pp-h2-lg mt-3">Then the slides.</h2>
          <div className="relative mx-auto mt-4 w-full max-w-xl shrink-0">
            <p className="sr-only">
              Three dashes start a new slide. Nothing to convert. Headings
              become slides, paragraphs become your notes — if you want it
              that way.
            </p>
            <p
              aria-hidden="true"
              className="pp-anim pp-lead pp-caption"
              style={{ opacity: `calc(1 - ${win(0.46, 0.56)})` }}
            >
              Three dashes start a new slide. Nothing to convert.
            </p>
            <p
              aria-hidden="true"
              className="pp-anim pp-lead pp-caption"
              style={{ opacity: win(0.56, 0.66) }}
            >
              Headings become slides, paragraphs become your notes —
              if you want it that way.
            </p>
            <p className="pp-lead invisible" aria-hidden="true">
              Headings become slides, paragraphs become your notes —
              if you want it that way.
            </p>
          </div>
          <Stage className="pp-fit mt-6 flex min-h-0 w-full max-w-5xl flex-1 items-center">
            <div className="pp-slide-box">
              <div
                className="pp-anim pp-slide-sheet absolute inset-0 overflow-hidden rounded-[24px] text-left shadow-pop"
                style={{
                  transform: `translateY(calc((1 - ${win(0.04, 0.32)}) * 5svh)) scale(calc(0.92 + ${win(0.04, 0.32)} * 0.08))`,
                  opacity: `calc(1 - ${win(0.52, 0.62)})`,
                }}
              >
                <ScaledSlide body={SLIDE_MAIN} features={DEFAULT_FEATURES} />
              </div>
              <div
                className="pp-anim pp-slide-sheet absolute inset-0 overflow-hidden rounded-[24px] text-left shadow-pop"
                style={{
                  opacity: win(0.54, 0.64),
                  transform: `scale(calc(0.97 + ${win(0.54, 0.64)} * 0.03))`,
                }}
              >
                <ScaledSlide body={SLIDE_SECOND} features={DEFAULT_FEATURES} />
              </div>
            </div>
          </Stage>
          <Stage className="mt-5 hidden h-[12svh] min-h-[76px] w-full max-w-5xl shrink-0 sm:block">
            <div
              className="pp-anim flex h-full justify-center gap-3"
              style={{
                opacity: win(0.62, 0.74),
                transform: `translateY(calc((1 - ${win(0.62, 0.74)}) * 22px))`,
              }}
            >
              {SLIDE_THUMBS.map((body, i) => (
                <div
                  key={i}
                  className="pp-slide-sheet relative aspect-video h-full overflow-hidden rounded-2xl text-left shadow-soft"
                >
                  <ScaledSlide body={body} features={DEFAULT_FEATURES} thumb />
                </div>
              ))}
            </div>
          </Stage>
          <div
            className="pp-anim mt-5 shrink-0"
            style={{
              opacity: win(0.56, 0.68),
              transform: `translateY(calc((1 - ${win(0.56, 0.68)}) * 16px))`,
            }}
            aria-hidden="true"
          >
            <span className="pp-subtitle">
              <span className="pp-dot" />
              Your notes, running like subtitles — only you see them.
            </span>
          </div>
          <p className="pp-footnote mt-4 shrink-0">
            A timer, laser and ink — and an editable .pptx when you need one.
          </p>
        </div>
      </section>

      {/* ── Export: the claim, then the evidence ────────────────── */}
      <section className="pp-surface-ivory px-5 py-24 sm:py-32" aria-label="Export and sharing">
        <div className="mx-auto max-w-5xl">
          <Eyebrow num="06">Export</Eyebrow>
          <h2 data-reveal className="zet-reveal pp-h2 mt-4">Leave in any format.</h2>
          <p data-reveal className="zet-reveal pp-spec mt-8" aria-hidden="true">
            1 file, the whole workspace.
          </p>
          <div className="mt-14">
            {[
              [
                "Print / PDF",
                "A typeset A4 page, images and diagrams embedded.",
                "Through the print dialog — choose “Save as PDF” there.",
              ],
              [
                ".pptx",
                "Editable slides in your theme; notes in the notes field.",
                "Code without syntax colours; diagrams and display math as named placeholders.",
              ],
              ["HTML", "One web page, images embedded.", "Math styling loads from a CDN."],
              [
                "Markdown",
                "Plain .md, images inlined.",
                "Speaker notes travel unless you strip them.",
              ],
              [
                "Bundle",
                "Every note, image, setting and snapshot in one file.",
                "The whole workspace, portable.",
              ],
              [
                "Share link",
                "A URL that carries the text — as an article, or as a slideshow.",
                "Embedded images stay behind; opening never overwrites the reader’s notes.",
              ],
              [
                "Room",
                "Write together through a relayed shared text.",
                "Anyone with the link can write; the last writer wins.",
              ],
            ].map(([title, desc, note], i) => (
              <div
                key={title}
                data-reveal
                style={{ transitionDelay: `${Math.min(i, 4) * 70}ms` }}
                className={`zet-reveal grid gap-1 py-6 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-10 ${i > 0 ? "border-t border-border/60" : ""}`}
              >
                <h3 className="font-serif text-[22px] font-semibold">{title}</h3>
                <div>
                  <p className="max-w-xl text-[17px] leading-7">{desc}</p>
                  <p className="pp-footnote mt-1">{note}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Privacy: typography on ink ──────────────────────────── */}
      <section className="pp-surface-ink px-5 py-28 text-center sm:py-36" aria-label="Privacy">
        <Eyebrow num="07">Privacy</Eyebrow>
        <p data-reveal className="zet-reveal pp-spec mt-8" aria-hidden="true">
          0 accounts. 0 uploads.
        </p>
        <h2 data-reveal className="zet-reveal pp-display mx-auto mt-8 max-w-4xl text-balance">
          Your words stay on this device.
        </h2>
        <p data-reveal className="zet-reveal pp-lead mx-auto mt-7 max-w-xl text-balance">
          No account, no upload. Notes live in this browser and
          autosave as you type.
        </p>
        <p data-reveal className="zet-reveal pp-footnote mx-auto mt-6 max-w-xl">
          Nothing leaves unless you share a link, export a file, or open
          a room — and a shared link cannot run script in the reader’s browser.
        </p>
      </section>

      {/* ── Finale: one claim, one door ─────────────────────────── */}
      <section
        className="pp-surface-ivory px-5 pb-16 pt-28 text-center sm:pt-36"
        aria-label="Start"
      >
        <h2 data-reveal className="zet-reveal pp-display">
          Less interface.
          <br />
          <span className="text-muted-foreground">More page.</span>
        </h2>
        <div data-reveal className="zet-reveal mt-12">
          <StartWriting large />
        </div>
        <p className="mt-6 text-[13px] text-muted-foreground">
          Free · no account · light like paper, dark like evening
        </p>
        <footer className="mx-auto mt-24 flex max-w-5xl flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-6 text-[13px] text-muted-foreground">
          <span className="font-serif text-[15px] font-semibold text-foreground">
            zet-tel{" "}
            <span className="ml-2 font-sans text-[12px] font-normal text-muted-foreground">
              build 2026-12-19 · r4-product3
            </span>
          </span>
          <span className="flex gap-5">
            <a href="/" onClick={markWelcomed} className="zet-trans hover:text-foreground">
              Open the editor
            </a>
            <a href="/?intent=learn" className="zet-trans hover:text-foreground">
              Learn markdown in the app
            </a>
          </span>
        </footer>
      </section>
    </main>
  );
}
