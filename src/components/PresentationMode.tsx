import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MarkdownPreview, type MdFeatures } from "./MarkdownPreview";

type Props = {
  source: string;
  filename: string;
  features: MdFeatures;
  onClose: () => void;
};

type Slide = { title: string; body: string };

function splitSlides(source: string): Slide[] {
  const explicit = source.split(/\n\s*---\s*\n/g).map((s) => s.trim()).filter(Boolean);
  const chunks =
    explicit.length > 1 ? explicit : source.split(/\n(?=#{1,2}\s+)/g).map((s) => s.trim()).filter(Boolean);
  const slides = (chunks.length ? chunks : [source]).map((body, i) => ({
    title: body.match(/^#{1,3}\s+(.+)$/m)?.[1]?.trim() || `Slide ${i + 1}`,
    body,
  }));
  return slides.length ? slides : [{ title: "Untitled", body: "# Untitled" }];
}

type Tool = "cursor" | "laser" | "pen";

export function PresentationMode({ source, filename, features, onClose }: Props) {
  const slides = useMemo(() => splitSlides(source), [source]);
  const [index, setIndex] = useState(0);
  const [tool, setTool] = useState<Tool>("cursor");
  const [penColor, setPenColor] = useState("#b08d4f");
  const [chromeHidden, setChromeHidden] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(true);
  const [notesOpen, setNotesOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [exporting, setExporting] = useState<"pptx" | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [overview, setOverview] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const laserRef = useRef<HTMLDivElement>(null);
  const active = slides[Math.min(index, slides.length - 1)];

  // ── timer ────────────────────────────────────────────────
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(id);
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
    if (!document.fullscreenElement) el.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  }, []);
  useEffect(() => {
    const on = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  // ── clear canvas whenever the slide changes ──────────────
  const clearInk = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    ctx?.clearRect(0, 0, c.width, c.height);
  }, []);
  useEffect(() => { clearInk(); }, [index, clearInk]);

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
      ctx?.scale(devicePixelRatio, devicePixelRatio);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [tool]);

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
      const ctx = canvasRef.current?.getContext("2d");
      if (!ctx) return;
      ctx.strokeStyle = penColor;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(last.current.x, last.current.y);
      ctx.lineTo(x, y);
      ctx.stroke();
      last.current = { x, y };
    }
  };
  const onPointerDown: React.PointerEventHandler = (e) => {
    if (tool !== "pen") return;
    const stage = stageRef.current!;
    const r = stage.getBoundingClientRect();
    drawing.current = true;
    last.current = { x: e.clientX - r.left, y: e.clientY - r.top };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onPointerUp = () => { drawing.current = false; last.current = null; };
  const onPointerLeave = () => {
    if (laserRef.current) laserRef.current.style.opacity = "0";
    drawing.current = false;
    last.current = null;
  };

  // ── keyboard ─────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (overview) { setOverview(false); return; }
        if (document.fullscreenElement) return; // let browser handle
        onClose();
      }
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") setIndex((i) => Math.min(slides.length - 1, i + 1));
      if (e.key === "ArrowLeft" || e.key === "PageUp") setIndex((i) => Math.max(0, i - 1));
      if (e.key === "Home") setIndex(0);
      if (e.key === "End") setIndex(slides.length - 1);
      const k = e.key.toLowerCase();
      if (k === "f") toggleFullscreen();
      if (k === "l") setTool((t) => (t === "laser" ? "cursor" : "laser"));
      if (k === "p") setTool((t) => (t === "pen" ? "cursor" : "pen"));
      if (k === "c") clearInk();
      if (k === "n") setNotesOpen((n) => !n);
      if (k === "g" || k === "o") setOverview((v) => !v);
      if (k === "t") setRunning((r) => !r);
      if (k === "?") setHelpOpen((v) => !v);
      const digit = Number(e.key);
      if (!Number.isNaN(digit) && digit >= 1 && digit <= 9) setIndex(Math.min(slides.length - 1, digit - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [slides.length, onClose, toggleFullscreen, clearInk, overview]);

  // ── PPTX export ──────────────────────────────────────────
  const exportPptx = useCallback(async () => {
    setExporting("pptx");
    try {
      const mod = await import("pptxgenjs");
      const PptxGenJS = (mod as any).default ?? mod;
      const pptx = new PptxGenJS();
      pptx.title = filename.replace(/\.md$/i, "");
      pptx.author = "zet-tel";
      pptx.layout = "LAYOUT_WIDE"; // 13.33 x 7.5

      slides.forEach((s) => {
        const slide = pptx.addSlide();
        slide.background = { color: "F7F2E9" };
        const body = s.body
          .replace(/^#{1,6}\s+.*$/m, "")
          .replace(/```[\s\S]*?```/g, (m) => m.replace(/```/g, "").trim())
          .replace(/^\s*[-*]\s+/gm, "• ")
          .replace(/^\s*\d+\.\s+/gm, (m) => m)
          .replace(/\*\*(.+?)\*\*/g, "$1")
          .replace(/\*(.+?)\*/g, "$1")
          .replace(/`([^`]+)`/g, "$1")
          .replace(/!\[[^\]]*]\([^)]+\)/g, "")
          .replace(/\[([^\]]+)]\(([^)]+)\)/g, "$1 ($2)")
          .trim();
        slide.addText(s.title, {
          x: 0.5, y: 0.4, w: 12.3, h: 1.0,
          fontSize: 36, bold: true, fontFace: "Georgia", color: "2B2620",
        });
        slide.addText(body || " ", {
          x: 0.5, y: 1.6, w: 12.3, h: 5.4,
          fontSize: 20, fontFace: "Georgia", color: "2B2620", valign: "top",
          paraSpaceAfter: 8,
        });
        slide.addText(`${filename.replace(/\.md$/i, "")}`, {
          x: 0.5, y: 7.05, w: 6, h: 0.3, fontSize: 10, color: "7A6F5F",
        });
      });

      await pptx.writeFile({ fileName: `${filename.replace(/\.md$/i, "") || "presentation"}.pptx` });
    } finally {
      setExporting(null);
    }
  }, [filename, slides]);

  const timeStr = useMemo(() => {
    const m = Math.floor(elapsed / 60), s = elapsed % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }, [elapsed]);

  const notes = useMemo(() => {
    const m = active.body.match(/<!--\s*notes?:\s*([\s\S]*?)-->/i);
    return m?.[1]?.trim() ?? "";
  }, [active]);

  return (
    <section ref={rootRef} className="fixed inset-0 z-[70] bg-background text-foreground">
      <div className="flex h-full flex-col">
        {/* ─── top bar ─── */}
        <header className={`flex h-14 shrink-0 items-center justify-between border-b border-border bg-surface/90 px-3 backdrop-blur transition-opacity sm:px-5 ${chromeHidden && fullscreen ? "opacity-0" : "opacity-100"}`}>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold tracking-tight">Presentation</div>
            <div className="truncate text-[11px] text-muted-foreground">
              {filename.replace(/\.md$/i, "")} · slide {index + 1} of {slides.length} · <span className="tabular-nums">{timeStr}</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <ToolBtn active={tool === "laser"} onClick={() => setTool((t) => (t === "laser" ? "cursor" : "laser"))} title="Laser pointer (L)">
              <LaserIcon />
            </ToolBtn>
            <ToolBtn active={tool === "pen"} onClick={() => setTool((t) => (t === "pen" ? "cursor" : "pen"))} title="Draw (P)">
              <PenIcon />
            </ToolBtn>
            {tool === "pen" && (
              <div className="flex items-center gap-1 rounded-full bg-muted/60 p-0.5">
                {["#b08d4f", "#a63d2f", "#4f6b4a", "#2b2620", "#f0e8d8"].map((c) => (
                  <button
                    key={c}
                    onClick={() => setPenColor(c)}
                    style={{ background: c }}
                    className={`h-4 w-4 rounded-full ring-1 ring-black/10 ${penColor === c ? "outline outline-2 outline-foreground/60" : ""}`}
                  />
                ))}
                <button onClick={clearInk} title="Clear ink (C)" className="ml-1 rounded-full bg-background px-2 py-0.5 text-[10px] hover:bg-muted">Clear</button>
              </div>
            )}
            <div className="mx-1 h-5 w-px bg-border" />
            <button onClick={() => setRunning((r) => !r)} title="Timer (T)" className="rounded-md border border-border px-2 py-1 text-[11px] tabular-nums hover:bg-muted">
              {running ? "Pause" : "Resume"} · {timeStr}
            </button>
            <button onClick={() => { setElapsed(0); }} title="Reset timer" className="rounded-md px-1.5 py-1 text-[11px] text-muted-foreground hover:bg-muted">↺</button>
            <div className="mx-1 h-5 w-px bg-border" />
            <button onClick={() => setOverview((v) => !v)} title="Slide overview (G)" className={`rounded-md border border-border px-2 py-1 text-[11px] ${overview ? "bg-muted" : "hover:bg-muted"}`}>Overview</button>
            <button onClick={() => setNotesOpen((n) => !n)} title="Notes (N)" className={`rounded-md border border-border px-2 py-1 text-[11px] ${notesOpen ? "bg-muted" : "hover:bg-muted"}`}>Notes</button>
            <button onClick={exportPptx} disabled={!!exporting} title="Export as PowerPoint (.pptx)" className="rounded-md border border-border px-2 py-1 text-[11px] hover:bg-muted disabled:opacity-50">
              {exporting === "pptx" ? "Exporting…" : ".pptx"}
            </button>
            <button onClick={() => window.print()} className="rounded-md border border-border px-2 py-1 text-[11px] hover:bg-muted">Print</button>
            <button onClick={toggleFullscreen} title="Fullscreen (F)" className="rounded-md border border-border px-2 py-1 text-[11px] hover:bg-muted">
              {fullscreen ? "Exit full" : "Fullscreen"}
            </button>
            <button onClick={() => setHelpOpen(true)} title="Shortcuts (?)" className="rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted">?</button>
            <button onClick={onClose} className="rounded-md bg-foreground px-3 py-1 text-[11px] font-medium text-background hover:opacity-90">Close</button>
          </div>
        </header>

        {/* ─── stage + sidebar ─── */}
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[210px_1fr]">
          <aside className={`scroll-clean order-2 flex gap-2 overflow-x-auto border-t border-border bg-muted/25 p-2 transition-opacity md:order-1 md:block md:overflow-y-auto md:border-r md:border-t-0 ${chromeHidden && fullscreen ? "md:opacity-0" : ""}`}>
            {slides.map((slide, i) => (
              <button
                key={`${slide.title}-${i}`}
                onClick={() => setIndex(i)}
                className={`min-w-[150px] rounded-lg border p-2 text-left transition md:mb-2 md:min-w-0 md:w-full ${i === index ? "border-primary bg-primary/10" : "border-border bg-surface hover:bg-muted"}`}
              >
                <div className="mb-1 text-[10px] font-medium text-muted-foreground">{String(i + 1).padStart(2, "0")}</div>
                <div className="line-clamp-2 text-xs font-semibold tracking-tight">{slide.title}</div>
              </button>
            ))}
          </aside>

          <div className="order-1 grid min-h-0 place-items-center bg-background p-3 md:order-2 md:p-8">
            <div
              ref={stageRef}
              onPointerMove={onPointerMove}
              onPointerDown={onPointerDown}
              onPointerUp={onPointerUp}
              onPointerLeave={onPointerLeave}
              className="present-frame relative"
              style={{ cursor: tool === "laser" ? "none" : tool === "pen" ? "crosshair" : "default" }}
            >
              <article key={index} className="present-slide zet-slide-in scroll-clean overflow-y-auto">
                <MarkdownPreview source={active.body} features={features} />
              </article>
              <canvas
                ref={canvasRef}
                className="pointer-events-none absolute inset-0 rounded-2xl"
              />
              {/* laser dot */}
              <div
                ref={laserRef}
                aria-hidden
                className="pointer-events-none absolute left-0 top-0 -ml-3 -mt-3 h-6 w-6 rounded-full opacity-0 transition-opacity"
                style={{
                  background: "radial-gradient(circle, rgba(239,68,68,0.95) 0%, rgba(239,68,68,0.6) 40%, rgba(239,68,68,0) 70%)",
                  boxShadow: "0 0 18px 6px rgba(239,68,68,0.55)",
                  display: tool === "laser" ? "block" : "none",
                }}
              />
              <div className="present-count">{index + 1} / {slides.length}</div>
              <div className="absolute inset-x-0 bottom-0 h-[3px] bg-muted/50">
                <div className="h-full bg-primary transition-all duration-500" style={{ width: `${((index + 1) / slides.length) * 100}%` }} />
              </div>
            </div>

            <div className={`mt-3 flex items-center gap-2 transition-opacity md:mt-4 ${chromeHidden && fullscreen ? "opacity-0" : "opacity-100"}`}>
              <button className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted" onClick={() => setIndex((i) => Math.max(0, i - 1))}>‹ Prev</button>
              <button className="rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background hover:opacity-90" onClick={() => setIndex((i) => Math.min(slides.length - 1, i + 1))}>Next ›</button>
            </div>
          </div>
        </div>

        {/* ─── overview grid ─── */}
        {overview && (
          <div className="scroll-clean absolute inset-0 z-20 overflow-y-auto bg-background/95 p-4 backdrop-blur sm:p-8">
            <div className="mx-auto max-w-5xl">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <div className="font-serif text-2xl font-semibold">All slides</div>
                  <div className="gold-line mt-2" />
                </div>
                <button onClick={() => setOverview(false)} className="glass rounded-full px-4 py-1.5 text-xs text-muted-foreground hover:text-foreground">Close · G</button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {slides.map((slide, i) => (
                  <button
                    key={`${slide.title}-${i}`}
                    onClick={() => { setIndex(i); setOverview(false); }}
                    className={`glass zet-rise aspect-video rounded-2xl p-4 text-left transition hover:-translate-y-0.5 ${i === index ? "outline outline-2 outline-primary" : ""}`}
                  >
                    <div className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{String(i + 1).padStart(2, "0")} / {slides.length}</div>
                    <div className="mt-2 line-clamp-2 font-serif text-lg font-semibold leading-snug">{slide.title}</div>
                    <div className="mt-2 line-clamp-3 text-[12px] leading-5 text-muted-foreground">
                      {slide.body.replace(/^#{1,6}\s+.*$/m, "").replace(/<!--[^]*?-->/g, "").replace(/[#>*`_-]/g, "").trim()}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ─── notes drawer ─── */}
        {notesOpen && (
          <div className="border-t border-border bg-muted/30 px-4 py-3 text-[12.5px]">
            <div className="mb-1 flex items-center justify-between text-[10.5px] uppercase tracking-wider text-muted-foreground">
              <span>Speaker notes</span>
              <span>Add <code className="rounded bg-background px-1">&lt;!-- notes: … --&gt;</code> to a slide</span>
            </div>
            <div className="max-h-28 overflow-y-auto whitespace-pre-wrap text-foreground/90">
              {notes || <span className="text-muted-foreground">No notes for this slide.</span>}
            </div>
          </div>
        )}
      </div>

      {helpOpen && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-background/70 backdrop-blur" onClick={() => setHelpOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-[min(28rem,92vw)] rounded-2xl border border-border bg-surface p-5 shadow-pop">
            <div className="mb-3 text-sm font-semibold">Presenter shortcuts</div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[12.5px]">
              {([
                ["→ / Space", "Next slide"],
                ["← ", "Previous slide"],
                ["1 – 9", "Jump to slide"],
                ["F", "Fullscreen"],
                ["L", "Laser pointer"],
                ["P", "Draw / annotate"],
                ["C", "Clear ink"],
                ["N", "Speaker notes"],
                ["G", "Slide overview"],
                ["T", "Pause / resume timer"],
                ["Esc", "Close"],
              ] as [string, string][]).map(([k, d]) => (
                <div key={k} className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">{d}</span>
                  <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10.5px]">{k}</kbd>
                </div>
              ))}
            </div>
            <button onClick={() => setHelpOpen(false)} className="mt-4 rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background">Close</button>
          </div>
        </div>
      )}
    </section>
  );
}

function ToolBtn({ active, onClick, title, children }: { active: boolean; onClick: () => void; title: string; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`inline-flex h-7 w-7 items-center justify-center rounded-md border text-foreground/80 transition ${active ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted"}`}
    >
      {children}
    </button>
  );
}

function LaserIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="2.5" fill="currentColor" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
    </svg>
  );
}
function PenIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
    </svg>
  );
}
