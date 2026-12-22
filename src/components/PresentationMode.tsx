import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MarkdownPreview } from "./MarkdownPreview";
import type { MdFeatures } from "@/lib/md-features";
import { SlideLayout } from "./SlideLayout";
import { findImages } from "@/lib/image-syntax";
import { preloadImageSrc, preloadZettelImage } from "@/lib/image-store";
import { splitSlides, exportPptx, SLIDE_THEMES, type SlideTheme } from "@/lib/slides";
import {
  classifySlide,
  displayBody,
  LAYOUT_NAMES,
  type ClassifiedSlide,
  type SlideLayoutName,
} from "@/lib/slide-layout";

type Props = {
  source: string;
  /** Note title for the presenter bar — never the working file
   *  name (untitled-4 tells the presenter nothing). */
  title: string;
  filename: string;
  features: MdFeatures;
  onClose: () => void;
  /** Auto-layout on/off (settings). Off = the centred stack. */
  autoLayout?: boolean;
  /** Add image files to a slide; resolves a message + undo. */
  onAddImages?: (
    files: File[],
    slideIndex: number,
  ) => Promise<{ message: string; undo?: () => void } | null>;
  /** Open the image-from-URL dialog for a slide. */
  onRequestImageUrl?: (slideIndex: number) => void;
  /** Write a layout directive into a slide. */
  onSetLayout?: (slideIndex: number, layout: SlideLayoutName | "auto") => void;
  /** Slide theme, one tap in the More menu. */
  slideTheme?: SlideTheme;
  onSetSlideTheme?: (theme: SlideTheme) => void;
  /** Titles deck: headings are slides, paragraphs are notes. */
  titlesDeck?: boolean;
  onToggleTitlesDeck?: () => void;
  /** Show speaker notes as subtitles on the stage. */
  subtitles?: boolean;
  /** Open one slide in the workbench. */
  onEditSlide?: (slideIndex: number) => void;
};

type Tool = "cursor" | "laser" | "pen";

export function PresentationMode({
  source,
  title,
  filename,
  features,
  onClose,
  autoLayout = true,
  onAddImages,
  onRequestImageUrl,
  onSetLayout,
  slideTheme = "paper",
  onSetSlideTheme,
  titlesDeck,
  onToggleTitlesDeck,
  subtitles: subtitlesProp = false,
  onEditSlide,
}: Props) {
  const [subtitles, setSubtitles] = useState(subtitlesProp);
  const slides = useMemo(() => splitSlides(source, autoLayout), [source, autoLayout]);
  const [dragOver, setDragOver] = useState(false);
  const [notice, setNotice] = useState<{ message: string; undo?: () => void } | null>(null);
  const [layoutMenu, setLayoutMenu] = useState(false);
  const [index, setIndex] = useState(0);
  const prevIndex = useRef(0);
  const dirRef = useRef<1 | -1>(1);
  // Latch the direction at navigation time. Deriving it per render
  // (index >= prev) flipped back to +1 on the very next render —
  // the presenter timer ticks every second — swapping the class
  // to zet-slide-in mid-animation and restarting a Previous
  // transition from the right, exactly like Next.
  if (index !== prevIndex.current) {
    dirRef.current = index > prevIndex.current ? 1 : -1;
    prevIndex.current = index;
  }
  const slideDir = dirRef.current;
  const [tool, setTool] = useState<Tool>("cursor");
  const [penColor, setPenColor] = useState("#b08d4f");
  const [chromeHidden, setChromeHidden] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  // The timer runs from the moment the deck opens; pausing is
  // one key (T) or the More menu, and the bar says "paused"
  // whenever it is not running.
  const [running, setRunning] = useState(true);
  const [targetMin, setTargetMin] = useState(0); // 0 = no target
  const [notesOpen, setNotesOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [exporting, setExporting] = useState<"pptx" | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [overview, setOverview] = useState(false);
  const [more, setMore] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const laserRef = useRef<HTMLDivElement>(null);
  const active = slides[Math.min(index, slides.length - 1)];

  // Decode the neighbouring slides' images before they are shown,
  // so a slide change never waits on the decoder or flashes a
  // placeholder. Overview preloads the whole deck once.
  useEffect(() => {
    const bodies = overview
      ? slides.map((sl) => sl.body)
      : [slides[index - 1]?.body, slides[index + 1]?.body, slides[index + 2]?.body];
    for (const body of bodies) {
      if (!body) continue;
      for (const img of findImages(body)) {
        if (img.src.startsWith("zettel://")) preloadZettelImage(img.src);
        else if (/^(https?:|data:image\/)/i.test(img.src)) preloadImageSrc(img.src);
      }
    }
  }, [index, overview, slides]);

  // ── timer ────────────────────────────────────────────────
  // Timestamp-based, running from the moment the deck opens:
  // elapsed derives from the start stamp, so a throttled or
  // coalesced interval can never leave it sitting at 00:00.
  const startedAt = useRef<number | null>(null);
  const banked = useRef(0);
  useEffect(() => {
    if (!running) {
      startedAt.current = null;
      return;
    }
    if (startedAt.current === null) startedAt.current = Date.now();
    const tick = () => {
      if (startedAt.current !== null) {
        setElapsed(banked.current + Math.floor((Date.now() - startedAt.current) / 1000));
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [running]);
  const toggleTimer = useCallback(() => {
    if (running && startedAt.current !== null) {
      banked.current += Math.floor((Date.now() - startedAt.current) / 1000);
      setElapsed(banked.current);
    }
    setRunning((r) => !r);
  }, [running]);
  const resetTimer = useCallback(() => {
    banked.current = 0;
    startedAt.current = running ? Date.now() : null;
    setElapsed(0);
  }, [running]);

  // ── auto-hide chrome after inactivity ────────────────────
  useEffect(() => {
    let t: number | undefined;
    const kick = () => {
      setChromeHidden(false);
      window.clearTimeout(t);
      t = window.setTimeout(() => setChromeHidden(true), 2500);
    };
    kick();
    window.addEventListener("mousemove", kick);
    window.addEventListener("keydown", kick);
    return () => {
      window.removeEventListener("mousemove", kick);
      window.removeEventListener("keydown", kick);
      window.clearTimeout(t);
    };
  }, []);

  // ── fullscreen ──────────────────────────────────────────
  const toggleFullscreen = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    if (!document.fullscreenElement) el.requestFullscreen?.().catch(() => undefined);
    else document.exitFullscreen?.().catch(() => undefined);
  }, []);
  useEffect(() => {
    const on = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  // Ink belongs to its slide: strokes are kept per slide and redrawn
  // on return, resize and tool change instead of being wiped.
  type Stroke = { color: string; points: { x: number; y: number }[] };
  const [ink, setInk] = useState<Record<number, Stroke[]>>({});
  const inkRef = useRef(ink);
  inkRef.current = ink;
  const redrawInk = useCallback(() => {
    const c = canvasRef.current;
    const stage = stageRef.current;
    if (!c || !stage) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const r = stage.getBoundingClientRect();
    ctx.clearRect(0, 0, r.width, r.height);
    for (const stroke of inkRef.current[index] ?? []) {
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      stroke.points.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();
    }
  }, [index]);
  const clearInk = useCallback(() => setInk((prev) => ({ ...prev, [index]: [] })), [index]);
  const undoInk = useCallback(() => {
    setInk((prev) => ({ ...prev, [index]: (prev[index] ?? []).slice(0, -1) }));
  }, [index]);
  useEffect(() => {
    redrawInk();
  }, [ink, redrawInk, tool]);

  // ── resize canvas to stage ───────────────────────────────
  useEffect(() => {
    const c = canvasRef.current;
    const stage = stageRef.current;
    if (!c || !stage) return;
    const resize = () => {
      const r = stage.getBoundingClientRect();
      c.width = r.width * devicePixelRatio;
      c.height = r.height * devicePixelRatio;
      c.style.width = `${r.width}px`;
      c.style.height = `${r.height}px`;
      const ctx = c.getContext("2d");
      ctx?.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      redrawInk();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [tool, redrawInk]);

  // ── laser + drawing pointer handlers ─────────────────────
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const onPointerMove: React.PointerEventHandler = (e) => {
    const stage = stageRef.current;
    if (!stage) return;
    const r = stage.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (tool !== "cursor" && laserRef.current) {
      laserRef.current.style.transform = `translate(${x}px, ${y}px)`;
      laserRef.current.style.opacity = "1";
    }
    if (tool === "pen" && drawing.current && last.current) {
      const from = last.current;
      setInk((prev) => {
        const strokes = [...(prev[index] ?? [])];
        const current = strokes[strokes.length - 1];
        if (current && current.color === penColor) {
          strokes[strokes.length - 1] = { ...current, points: [...current.points, { x, y }] };
        } else {
          strokes.push({ color: penColor, points: [from, { x, y }] });
        }
        return { ...prev, [index]: strokes };
      });
      last.current = { x, y };
    }
  };
  const onPointerDown: React.PointerEventHandler = (e) => {
    if (tool !== "pen") return;
    const stage = stageRef.current!;
    const r = stage.getBoundingClientRect();
    drawing.current = true;
    last.current = { x: e.clientX - r.left, y: e.clientY - r.top };
    setInk((prev) => ({
      ...prev,
      [index]: [...(prev[index] ?? []), { color: penColor, points: [last.current!] }],
    }));
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onPointerUp = () => {
    drawing.current = false;
    last.current = null;
  };
  const onPointerLeave = () => {
    if (laserRef.current) laserRef.current.style.opacity = "0";
    drawing.current = false;
    last.current = null;
  };

  // ── keyboard ─────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (e.key === "Escape") {
        // Capture phase + stopPropagation: Escape always leaves the
        // innermost layer (menu, overview, help), never the deck,
        // whatever element currently has focus.
        e.preventDefault();
        e.stopPropagation();
        if (more) {
          setMore(false);
          return;
        }
        if (notesOpen) {
          setNotesOpen(false);
          return;
        }
        if (overview) {
          setOverview(false);
          return;
        }
        if (helpOpen) {
          setHelpOpen(false);
          return;
        }
        if (document.fullscreenElement) return; // let browser handle
        onClose();
        return;
      }
      if (overview) {
        const k0 = e.key.toLowerCase();
        if (k0 === "g" || k0 === "o") {
          setOverview(false);
          return;
        }
        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
          e.preventDefault();
          setIndex((i) => Math.min(slides.length - 1, i + 1));
          return;
        }
        if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
          e.preventDefault();
          setIndex((i) => Math.max(0, i - 1));
          return;
        }
        if (e.key === "Enter") {
          setOverview(false);
          return;
        }
        return;
      }
      // An overlong slide scrolls first: arrows and Page keys move
      // through the slide until its end, only then change slides.
      // (ArrowDown previously did nothing on stage and PageDown
      // jumped straight past the unread lines.)
      const denseEl = rootRef.current?.querySelector<HTMLElement>(".present-dense");
      const scrollDense = (dir: 1 | -1, page: boolean): boolean => {
        if (!denseEl) return false;
        const max = denseEl.scrollHeight - denseEl.clientHeight;
        // A dense slide exists: arrows/Page keys belong to it
        // until its very end (or start), even if layout has not
        // settled enough for scrollHeight to exceed the box yet.
        // Returning false early changed slides before the last
        // lines of a 25-line single-block slide were shown.
        if (dir > 0 && denseEl.scrollTop >= max - 2 && max > 1) return false;
        if (dir < 0 && denseEl.scrollTop <= 2) return false;
        const before = denseEl.scrollTop;
        const step = page ? denseEl.clientHeight * 0.85 : 120;
        denseEl.scrollTop = Math.min(Math.max(0, max), Math.max(0, before + dir * step));
        return true;
      };
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (!scrollDense(1, false)) setIndex((i) => Math.min(slides.length - 1, i + 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        if (!scrollDense(-1, false)) setIndex((i) => Math.max(0, i - 1));
        return;
      }
      if (e.key === "PageDown") {
        e.preventDefault();
        if (!scrollDense(1, true)) setIndex((i) => Math.min(slides.length - 1, i + 1));
        return;
      }
      if (e.key === "PageUp") {
        e.preventDefault();
        if (!scrollDense(-1, true)) setIndex((i) => Math.max(0, i - 1));
        return;
      }
      if (e.key === "ArrowRight" || (e.key === " " && !(target instanceof HTMLButtonElement))) {
        if (e.key === " ") e.preventDefault();
        setIndex((i) => Math.min(slides.length - 1, i + 1));
      }
      if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
      if (e.key === "Home") setIndex(0);
      if (e.key === "End") setIndex(slides.length - 1);
      const k = e.key.toLowerCase();
      if (k === "f") toggleFullscreen();
      if (k === "l") setTool((t) => (t === "laser" ? "cursor" : "laser"));
      if (k === "p") setTool((t) => (t === "pen" ? "cursor" : "pen"));
      if (k === "c") clearInk();
      if (k === "n") setNotesOpen((n) => !n);
      if (k === "g" || k === "o") setOverview((v) => !v);
      if (k === "t") toggleTimer();
      if (k === "?") setHelpOpen((v) => !v);
      const digit = Number(e.key);
      if (!Number.isNaN(digit) && digit >= 1 && digit <= 9)
        setIndex(Math.min(slides.length - 1, digit - 1));
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [
    slides.length,
    onClose,
    toggleFullscreen,
    clearInk,
    overview,
    more,
    helpOpen,
    notesOpen,
    toggleTimer,
  ]);

  // ── PPTX export: the one shared implementation ──────────
  const exportPptxLocal = useCallback(async () => {
    setExporting("pptx");
    try {
      const { warnings } = await exportPptx(source, filename, autoLayout, slideTheme);
      setNotice({
        message: warnings.length
          ? `PowerPoint exported. ${warnings.join(" ")}`
          : "PowerPoint exported — notes are in the notes field.",
      });
    } catch (e: unknown) {
      const detail =
        typeof e === "object" && e !== null && "message" in e && e.message != null ? e.message : e;
      setNotice({ message: `PPTX failed: ${String(detail)}` });
    } finally {
      setExporting(null);
    }
  }, [filename, source, autoLayout, slideTheme]);

  // Adding an image is the one write Present makes: an explicit
  // drop, paste or menu choice, applied to the current slide,
  // announced with an undo. No caret, no mode surprise.
  const addImagesHere = useCallback(
    async (files: File[]) => {
      if (!onAddImages || !files.length) return;
      const result = await onAddImages(files, index);
      if (result) setNotice(result);
    },
    [onAddImages, index],
  );
  const pickImageHere = useCallback(() => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "image/*";
    inp.multiple = true;
    inp.onchange = () => {
      const files = Array.from(inp.files ?? []);
      if (files.length) void addImagesHere(files);
    };
    inp.click();
  }, [addImagesHere]);
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), notice.undo ? 7000 : 5200);
    return () => window.clearTimeout(t);
  }, [notice]);

  const timeStr = useMemo(() => {
    const m = Math.floor(elapsed / 60),
      s = elapsed % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }, [elapsed]);

  const notes = active.notes;
  const next = slides[index + 1];

  // No page scrollbar behind the stage.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const atStart = index <= 0;
  const atEnd = index >= slides.length - 1;

  return (
    <section
      ref={rootRef}
      className={`slide-theme-${slideTheme} fixed inset-0 z-[70] overflow-hidden bg-surface text-foreground`}
      onDragOver={(e) => {
        if (onAddImages && Array.from(e.dataTransfer.types).includes("Files")) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const files = Array.from(e.dataTransfer.files ?? []);
        if (files.length) void addImagesHere(files);
      }}
      onPaste={(e) => {
        const files = Array.from(e.clipboardData?.items ?? [])
          .filter((it) => it.type.startsWith("image/"))
          .map((it) => it.getAsFile())
          .filter((f): f is File => !!f);
        if (files.length) {
          e.preventDefault();
          void addImagesHere(files);
        }
      }}
    >
      {dragOver && (
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-background/60">
          <div className="sheet rounded-2xl border border-dashed border-foreground/30 px-8 py-6 text-center">
            <div className="text-base font-medium tracking-tight">
              Add image to slide {index + 1}
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              It lands at the end of this slide; the layout adjusts.
            </div>
          </div>
        </div>
      )}
      {notice && (
        <div className="absolute inset-x-0 bottom-20 z-50 flex justify-center px-3">
          <div className="sheet flex max-w-xl items-center gap-3 rounded-full py-1.5 pl-4 pr-1.5 text-[12px] text-foreground shadow-pop">
            <span className="min-w-0">{notice.message}</span>
            {notice.undo && (
              <button
                onClick={() => {
                  notice.undo?.();
                  setNotice(null);
                }}
                className="shrink-0 rounded-full bg-foreground px-3 py-1 font-medium text-background"
              >
                Undo
              </button>
            )}
            <button
              onClick={() => setNotice(null)}
              aria-label="Dismiss"
              className="shrink-0 rounded-full px-2 py-1 text-muted-foreground hover:text-foreground"
            >
              ✕
            </button>
          </div>
        </div>
      )}
      <div className="flex h-full flex-col">
        {/* ─── stage: the slide fills the viewport ─── */}
        <div className="relative min-h-0 flex-1">
          <div
            ref={stageRef}
            onPointerMove={onPointerMove}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerLeave}
            className="present-frame relative"
            style={{ cursor: tool === "laser" ? "none" : tool === "pen" ? "crosshair" : "default" }}
          >
            <ScaledSlide
              body={active.body}
              classified={active.classified}
              features={features}
              animate
              dir={slideDir}
              slideKey={index}
            />
            {subtitles && notes && (
              <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center px-4">
                <p className="max-w-3xl rounded-2xl bg-black/55 px-4 py-2 text-center text-[15px] leading-6 text-[#f7f2e9]">
                  {notes.length > 280 ? `${notes.slice(0, 280)}…` : notes}
                </p>
              </div>
            )}
            <canvas ref={canvasRef} className="pointer-events-none absolute inset-0" />
            <div
              ref={laserRef}
              aria-hidden
              className="pointer-events-none absolute left-0 top-0 -ml-3 -mt-3 h-6 w-6 rounded-full opacity-0 transition-opacity"
              style={{
                background:
                  "radial-gradient(circle, rgba(239,68,68,0.95) 0%, rgba(239,68,68,0.6) 40%, rgba(239,68,68,0) 70%)",
                boxShadow: "0 0 18px 6px rgba(239,68,68,0.55)",
                display: tool === "laser" ? "block" : "none",
              }}
            />
          </div>

          {/* ─── overview: 16:9 filmstrip grid ─── */}
          {overview && (
            <div className="scroll-clean absolute inset-0 z-20 overflow-y-auto bg-background p-4 sm:p-8">
              <div className="mx-auto max-w-5xl">
                <div className="mb-5 flex items-center justify-between">
                  <div className="font-serif text-2xl font-semibold">All slides</div>
                  <button
                    onClick={() => setOverview(false)}
                    className="sheet rounded-full px-4 py-1.5 text-xs text-muted-foreground hover:text-foreground"
                  >
                    Back · G
                  </button>
                </div>
                <div className="grid items-start gap-x-3 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                  {slides.map((slide, i) => (
                    <div key={`${slide.title}-${i}`} className="group block w-full">
                      <button
                        onClick={() => {
                          setIndex(i);
                          setOverview(false);
                        }}
                        className="block w-full p-0 text-left"
                      >
                        {/* The thumbnail itself is exactly 16:9 and the
                          slide fills it edge to edge. The caption sits
                          below the card like a filmstrip label — as an
                          overlay pill it covered the quote on dense
                          slides. Selection is an inset shadow, not an
                          outline, so the measured card stays 16:9. */}
                        <div
                          style={{ aspectRatio: "16 / 9" }}
                          className={`sheet relative w-full overflow-hidden rounded-2xl ${i === index ? "shadow-[inset_0_0_0_2px_var(--primary)]" : ""}`}
                        >
                          <div
                            className="pointer-events-none absolute inset-0 bg-surface"
                            aria-hidden="true"
                          >
                            <ScaledSlide
                              body={slide.body}
                              classified={slide.classified}
                              features={features}
                              thumb
                            />
                          </div>
                        </div>
                        <div className="mt-1.5 flex items-baseline gap-1.5 px-1 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                          <span className="shrink-0 tabular-nums">
                            {String(i + 1).padStart(2, "0")} / {slides.length}
                          </span>
                          <span className="truncate normal-case tracking-normal text-foreground/75">
                            {slide.title}
                          </span>
                          <span className="ml-auto shrink-0 normal-case tracking-normal">
                            {slide.classified.layout}
                            {slide.classified.long ? " · long" : ""}
                          </span>
                        </div>
                      </button>
                      {onEditSlide && (
                        <button
                          onClick={() => onEditSlide(i)}
                          className="mt-1 rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-foreground/80 hover:bg-accent"
                        >
                          Edit slide
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ─── notes drawer ─── */}
        {notesOpen && (
          <div className="sheet border-t border-border px-4 py-3 text-[13px]">
            <div className="mb-1 flex items-center justify-between text-[11px] uppercase tracking-wider text-muted-foreground">
              <span>Speaker notes</span>
              <span>
                Add <code className="rounded bg-background px-1">&lt;!-- notes: … --&gt;</code> to a
                slide
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
              <div className="max-h-32 overflow-y-auto whitespace-pre-wrap text-foreground/90">
                {notes || <span className="text-muted-foreground">No notes for this slide.</span>}
              </div>
              <div>
                <div className="mb-1 text-[11px] uppercase tracking-wider text-muted-foreground">
                  {next ? `Next · ${next.title}` : "Last slide"}
                </div>
                {next && (
                  <div className="relative aspect-video overflow-hidden rounded-xl border border-border bg-surface">
                    <ScaledSlide
                      body={next.body}
                      classified={next.classified}
                      features={features}
                      thumb
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ─── one bottom bar: Prev · counter · Next · ••• · Close ─── */}
        <footer
          aria-hidden={chromeHidden && !more && !overview}
          className={`relative z-30 shrink-0 bg-surface px-3 pb-3 pt-2 zet-trans ${
            overview
              ? "hidden"
              : chromeHidden && !more
                ? "pointer-events-none opacity-0"
                : "opacity-100"
          }`}
        >
          {/* Transparent click-catcher only: the dimming/blur scrim
              sat in the footer's stacking context above the whole
              stage and blanked the slide behind the tools menu. */}
          {more && (
            <div
              className="fixed inset-0 z-0"
              onMouseDown={() => setMore(false)}
              aria-hidden="true"
            />
          )}
          <div className="relative z-10 mx-auto w-full max-w-[560px]">
            <div className="sheet relative flex h-12 w-full items-center gap-1 overflow-hidden rounded-full border border-border px-1.5">
              {/* Progress lives inside the pill — one element, one gold
                  line along its lower edge, not a second bar floating
                  under the slide. */}
              {/* Centred under the counter, so it reads as progress —
                  spanning the pill made it look like an underline
                  under Prev on the first slide. */}
              <div
                className="pointer-events-none absolute bottom-[5px] left-1/2 h-[2px] w-24 max-w-[30%] -translate-x-1/2 overflow-hidden rounded-full bg-muted"
                aria-hidden="true"
              >
                <div
                  className="h-full w-full origin-left rounded-full bg-primary zet-trans"
                  style={{ transform: `scaleX(${(index + 1) / slides.length})` }}
                />
              </div>
              <button
                disabled={atStart}
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                className="h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium text-foreground/85 zet-trans hover:bg-muted disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent"
              >
                ‹ Prev
              </button>
              <span className="min-w-0 flex-1 truncate text-center text-[12px] tabular-nums text-muted-foreground">
                {index + 1} / {slides.length}
                <span className="hidden sm:inline">
                  {" "}
                  · {title} ·{" "}
                  <span
                    className={
                      targetMin > 0 && elapsed > targetMin * 60
                        ? "font-semibold text-destructive"
                        : ""
                    }
                  >
                    {timeStr}
                    {targetMin > 0 ? ` / ${targetMin}:00` : ""}
                  </span>
                  {running ? "" : " · paused"}
                </span>
              </span>
              <button
                disabled={atEnd}
                onClick={() => setIndex((i) => Math.min(slides.length - 1, i + 1))}
                className="h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium text-foreground/85 zet-trans hover:bg-muted disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent"
              >
                Next ›
              </button>
              <span className="h-5 w-px shrink-0 bg-border" />
              <button
                onClick={() => setMore((v) => !v)}
                aria-label="More presenter tools"
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground zet-trans hover:bg-muted hover:text-foreground ${more ? "bg-muted text-foreground" : ""}`}
              >
                <DotsIcon />
              </button>
              <button
                onClick={onClose}
                className="h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium text-foreground/85 zet-trans hover:bg-muted"
              >
                Close
              </button>
            </div>

            {more && (
              <div
                data-pop
                className="sheet zet-pop absolute bottom-full right-0 z-20 mb-2 max-h-[76dvh] w-[260px] overflow-y-auto scroll-clean rounded-3xl p-1.5 text-[13px] shadow-pop"
              >
                <MoreItem
                  onClick={() => {
                    setOverview(true);
                    setMore(false);
                  }}
                  hint="G"
                >
                  Slide overview
                </MoreItem>
                <MoreItem
                  onClick={() => {
                    setNotesOpen((n) => !n);
                    setMore(false);
                  }}
                  hint={notesOpen ? "on · N" : "N"}
                >
                  Speaker notes
                </MoreItem>
                <div className="my-1 h-px bg-border" />
                <MoreItem
                  onClick={() => setTool((t) => (t === "laser" ? "cursor" : "laser"))}
                  hint={tool === "laser" ? "on · L" : "L"}
                >
                  Laser pointer
                </MoreItem>
                <MoreItem
                  onClick={() => setTool((t) => (t === "pen" ? "cursor" : "pen"))}
                  hint={tool === "pen" ? "on · P" : "P"}
                >
                  Draw
                </MoreItem>
                {tool === "pen" && (
                  <div className="flex items-center gap-1.5 px-2.5 py-1.5">
                    {["#b08d4f", "#a63d2f", "#4f6b4a", "#2b2620", "#f0e8d8"].map((c) => (
                      <button
                        key={c}
                        onClick={() => setPenColor(c)}
                        style={{ background: c }}
                        aria-label={`Pen colour ${c}`}
                        className={`h-5 w-5 rounded-full ring-1 ring-black/10 ${penColor === c ? "outline outline-2 outline-foreground/60" : ""}`}
                      />
                    ))}
                    <button
                      onClick={undoInk}
                      className="ml-auto rounded-full bg-muted px-2.5 py-1 text-[11px] hover:bg-accent"
                    >
                      Undo stroke
                    </button>
                    <button
                      onClick={clearInk}
                      className="rounded-full bg-muted px-2.5 py-1 text-[11px] hover:bg-accent"
                    >
                      Clear
                    </button>
                  </div>
                )}
                <div className="my-1 h-px bg-border" />
                <MoreItem onClick={toggleTimer} hint={timeStr}>
                  {running ? "Pause timer" : "Resume timer"}
                </MoreItem>
                <MoreItem onClick={resetTimer}>Reset timer</MoreItem>
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] text-muted-foreground">
                  <span>Target</span>
                  {[0, 5, 10, 20].map((m) => (
                    <button
                      key={m}
                      onClick={() => setTargetMin(m)}
                      className={`rounded-full px-2 py-0.5 ${targetMin === m ? "bg-foreground text-background" : "bg-muted"}`}
                    >
                      {m === 0 ? "off" : `${m}m`}
                    </button>
                  ))}
                </div>
                <div className="my-1 h-px bg-border" />
                {onAddImages && (
                  <MoreItem
                    onClick={() => {
                      pickImageHere();
                      setMore(false);
                    }}
                  >
                    Add image to this slide…
                  </MoreItem>
                )}
                {onRequestImageUrl && (
                  <MoreItem
                    onClick={() => {
                      onRequestImageUrl(index);
                      setMore(false);
                    }}
                  >
                    Image from URL to this slide…
                  </MoreItem>
                )}
                {onSetLayout && (
                  <>
                    <MoreItem
                      onClick={() => setLayoutMenu((v) => !v)}
                      hint={active.classified.directive ?? `auto · ${active.classified.layout}`}
                    >
                      Slide layout…
                    </MoreItem>
                    {layoutMenu && (
                      <div className="mx-1 mb-1 grid grid-cols-2 gap-0.5 rounded-2xl bg-muted/50 p-1">
                        {(["auto", ...LAYOUT_NAMES] as const).map((name) => (
                          <button
                            key={name}
                            onClick={() => {
                              onSetLayout(index, name);
                              setLayoutMenu(false);
                              setMore(false);
                              setNotice({
                                message:
                                  name === "auto"
                                    ? "Layout: automatic for this slide."
                                    : `Layout directive written: ${name}. It travels with the text.`,
                              });
                            }}
                            className={`rounded-xl px-2 py-1 text-left text-[12px] zet-trans hover:bg-accent ${
                              (active.classified.directive ?? "auto") === name
                                ? "bg-background font-medium shadow-soft"
                                : "text-foreground/80"
                            }`}
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
                <div className="px-2.5 py-1.5">
                  <div className="mb-1.5 text-[11px] uppercase tracking-wider text-muted-foreground">
                    Slide theme
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {SLIDE_THEMES.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => onSetSlideTheme?.(t.id)}
                        aria-pressed={slideTheme === t.id}
                        className={`rounded-full px-2.5 py-1 text-[12px] zet-trans ${
                          slideTheme === t.id
                            ? "bg-foreground font-medium text-background"
                            : "bg-muted text-foreground/80 hover:bg-accent"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
                {onToggleTitlesDeck && (
                  <MoreItem
                    onClick={() => {
                      onToggleTitlesDeck();
                      setNotice({
                        message: titlesDeck
                          ? "Titles deck off — slides follow --- again."
                          : "Titles deck on: headings are slides, paragraphs are your speaker notes.",
                      });
                    }}
                    hint={titlesDeck ? "on" : "off"}
                  >
                    Titles as slides, paragraphs as notes
                  </MoreItem>
                )}
                <MoreItem onClick={() => setSubtitles((v) => !v)} hint={subtitles ? "on" : "off"}>
                  Notes as subtitles
                </MoreItem>
                <div className="my-1 h-px bg-border" />
                <MoreItem
                  onClick={() => {
                    exportPptxLocal();
                    setMore(false);
                  }}
                  hint=".pptx"
                >
                  {exporting === "pptx" ? "Exporting…" : "Export PowerPoint"}
                </MoreItem>
                <MoreItem
                  onClick={() => {
                    window.print();
                    setMore(false);
                  }}
                >
                  Print
                </MoreItem>
                <MoreItem
                  onClick={() => {
                    toggleFullscreen();
                    setMore(false);
                  }}
                  hint="F"
                >
                  {fullscreen ? "Exit fullscreen" : "Fullscreen"}
                </MoreItem>
                <MoreItem
                  onClick={() => {
                    setHelpOpen(true);
                    setMore(false);
                  }}
                  hint="?"
                >
                  Shortcuts
                </MoreItem>
              </div>
            )}
          </div>
        </footer>
      </div>

      {helpOpen && (
        <div
          className="scrim fixed inset-0 z-[80] grid place-items-center px-3"
          onClick={() => setHelpOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="sheet w-[min(28rem,92vw)] rounded-3xl p-5 shadow-pop"
          >
            <div className="mb-3 text-sm font-semibold">Presenter shortcuts</div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px]">
              {(
                [
                  ["→ / Space", "Next slide"],
                  ["←", "Previous slide"],
                  ["↓ / ↑", "Scroll long slide, then change"],
                  ["1 – 9", "Jump to slide"],
                  ["F", "Fullscreen"],
                  ["L", "Laser pointer"],
                  ["P", "Draw / annotate"],
                  ["C", "Clear ink on this slide"],
                  ["N", "Speaker notes"],
                  ["G", "Slide overview"],
                  ["T", "Pause / resume timer"],
                  ["Esc", "Close"],
                ] as [string, string][]
              ).map(([k, d]) => (
                <div key={k} className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">{d}</span>
                  <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">{k}</kbd>
                </div>
              ))}
            </div>
            <button
              onClick={() => setHelpOpen(false)}
              className="mt-4 rounded-full bg-foreground px-4 py-1.5 text-xs font-medium text-background"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/* One design size (1120×630), scaled to fit its box — the whole
   slide is always visible, centred, never clipped by chrome.
   Used for the stage, overview thumbnails and the product page.
   Auto-layout slides render their zones at exactly 1120×630;
   `stack` keeps the measured centred flow, dense scroll included. */
export function ScaledSlide({
  body,
  features,
  animate,
  thumb,
  classified,
  dir = 1,
  slideKey,
}: {
  body: string;
  features: MdFeatures;
  animate?: boolean;
  thumb?: boolean;
  classified?: ClassifiedSlide;
  dir?: 1 | -1;
  slideKey?: number;
}) {
  const slide = classified ?? classifySlide(body);
  const layoutSlide = slide.layout !== "stack";
  const boxRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number | null>(null);
  // Thumbnails of layout slides measure their real content height:
  // a long quote/code/image slide is taller than the 630 design
  // height, and fitting by 630 alone clipped it in miniatures.
  const [thumbH, setThumbH] = useState<{ key: string; h: number } | null>(null);
  const thumbKey = `${slide.layout}:${body}`;
  // The measured height is keyed to its body and never revised
  // downwards for that body. The old unkeyed state plus a
  // ResizeObserver that kept running after the dense branch
  // unmounted the measured element read offsetHeight 0 from the
  // detached node, dropped contentH back to 630, flipped dense
  // off, remounted the scroller and snapped a long slide blank
  // to its top on wheel/keyboard/scrollbar input.
  const [measured, setMeasured] = useState<{ body: string; h: number } | null>(null);
  const contentH = layoutSlide
    ? thumb && thumbH?.key === thumbKey
      ? thumbH.h
      : 630
    : measured?.body === body
      ? measured.h
      : 630;
  const dense = !thumb && (layoutSlide ? slide.long : contentH > 630 * 1.55);

  useEffect(() => {
    // Once dense, stop measuring entirely: the dense branch has
    // no scaled inner to measure, and any stale measurement can
    // only flip the slide back and destroy its scroll position.
    if (dense) return;
    const box = boxRef.current;
    const inner = innerRef.current;
    if (!box || !inner) return;
    const fit = () => {
      const bw = box.clientWidth;
      const bh = box.clientHeight;
      if (!bw || !bh) return;
      if (layoutSlide) {
        // Zones are the design size; fit the whole stage. In a
        // thumbnail, content taller than the design height (long
        // quote/code/image) scales down whole instead of clipping
        // — and the fit reruns when the layout changes under the
        // same body, which a body-only dependency missed, leaving
        // a stale tiny scale (a narrow cropped strip).
        let h = 630;
        let w = 1120;
        if (thumb && inner.isConnected) {
          const child = inner.firstElementChild as HTMLElement | null;
          if (child) {
            h = Math.max(630, child.scrollHeight);
            // Content wider than the design width (long unbroken
            // lines, wide tables) scales down whole too — fitting
            // by 1120 alone clipped it at the thumbnail's right
            // edge.
            w = Math.max(1120, child.scrollWidth);
          }
          setThumbH((prev) =>
            prev?.key === thumbKey && prev.h >= h ? prev : { key: thumbKey, h },
          );
        }
        setScale(Math.min(bw / w, bh / h));
        return;
      }
      // One rule for stage and thumbnails: scale the whole
      // 1120-wide slide to fit the box. A sparse slide is exactly
      // 630 tall and fills a 16:9 card edge to edge; a dense slide
      // is taller than 630 and scales down a touch instead of
      // clipping its heading and quote against the card edges
      // (scaling thumbnails by width alone did exactly that).
      // Natural height = prose + the slide's 64px top/bottom
      // padding. Measuring the slide element itself goes stale once
      // it fills the wrapper (height: 100%), which left sparse
      // slides top-anchored over a void.
      if (!inner.isConnected) return;
      const child = inner.firstElementChild as HTMLElement | null;
      const natural = child ? child.offsetHeight + 128 : inner.offsetHeight;
      const ch = Math.max(630, natural);
      // Same width guard as layout thumbnails: wider-than-design
      // content scales down whole, never clips at the right edge.
      const cw = thumb && child ? Math.max(1120, child.scrollWidth + 152) : 1120;
      setMeasured((prev) => (prev?.body === body && prev.h >= ch ? prev : { body, h: ch }));
      setScale(Math.min(bw / cw, bh / ch));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    ro.observe(inner);
    let cancelled = false;
    document.fonts?.ready
      .then(() => {
        if (!cancelled) fit();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [body, thumb, dense, layoutSlide, slide.layout, slide.scale, thumbKey]);

  // Honest handling of an overlong slide: past roughly 1.55x the
  // design height (or when the classifier estimates overflow),
  // fitting everything would shrink the type below reading size.
  // On the stage (not in thumbnails) such a slide renders at a
  // fixed readable size and scrolls, with a hint to split it.
  // Never microtext, never clipped lines. `dense` is latched per
  // body above, so the scroller mounts once and keeps position.
  const denseRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Every dense slide starts at its first line, visibly.
    if (denseRef.current) denseRef.current.scrollTop = 0;
  }, [body, dense]);
  if (dense) {
    return (
      <div
        ref={boxRef}
        className="absolute inset-0 flex flex-col overflow-hidden bg-surface"
        style={{ opacity: 1 }}
      >
        {/* Hint in flow, never an overlay: it cannot cover a line
            mid-scroll, and the scroll box below it is the only
            scroller. No reveal/entrance animation, no scaled or
            centred wrapper — a tall single-paragraph block faded
            to a blank cream slide under the old structure. */}
        <div className="flex shrink-0 justify-center px-4 pt-3">
          <div className="rounded-full border border-border bg-surface px-3 py-1 text-center text-[11px] text-muted-foreground shadow-soft">
            Long slide — scrolls at reading size. Split it with --- for the stage.
          </div>
        </div>
        <div
          ref={denseRef}
          className="present-dense min-h-0 flex-1 px-6 pb-16 pt-8 sm:px-12"
          tabIndex={0}
          aria-label="Long slide, scrollable"
          style={{ touchAction: "pan-y", opacity: 1, transform: "none", animation: "none" }}
        >
          <div className="present-dense-inner mx-auto" style={{ width: "100%", maxWidth: 880 }}>
            <MarkdownPreview source={displayBody(slide.body)} features={features} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={boxRef} className="absolute inset-0 overflow-hidden">
      {/* Centring lives on this wrapper; the slide-in animation on the
          inner element must never override the translate/scale, or the
          slide anchors to the bottom-right quadrant and clips. */}
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: 1120,
          height: contentH,
          opacity: scale === null ? 0 : 1,
          transform: `translate(-50%, -50%) scale(${scale ?? 0.5})`,
          transformOrigin: "center",
        }}
      >
        <div
          key={slideKey ?? body}
          ref={innerRef}
          className={
            layoutSlide
              ? `present-frame ${animate ? (dir < 0 ? "zet-slide-in-back" : "zet-slide-in") : ""}`
              : `present-slide ${thumb ? "present-slide-thumb" : ""} ${
                  animate ? (dir < 0 ? "zet-slide-in-back" : "zet-slide-in") : ""
                }`
          }
          style={layoutSlide ? { width: 1120, height: contentH } : undefined}
        >
          {layoutSlide ? (
            <SlideLayout slide={slide} features={features} />
          ) : (
            <MarkdownPreview source={displayBody(slide.body)} features={features} />
          )}
        </div>
      </div>
    </div>
  );
}

function MoreItem({
  children,
  onClick,
  hint,
}: {
  children: React.ReactNode;
  onClick: () => void;
  hint?: string;
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-foreground/90 zet-trans hover:bg-accent"
    >
      <span>{children}</span>
      {hint && <span className="text-[10px] tabular-nums text-muted-foreground">{hint}</span>}
    </button>
  );
}

function DotsIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <circle cx="5" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="19" cy="12" r="1.4" />
    </svg>
  );
}
