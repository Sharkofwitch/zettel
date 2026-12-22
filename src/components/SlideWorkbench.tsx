import { memo, useEffect, useMemo, useRef, useState } from "react";
import { ScaledSlide } from "./PresentationMode";
import type { MdFeatures } from "@/lib/md-features";
import {
  classifySlide,
  layoutCandidates,
  type ClassifiedSlide,
  type SlideLayoutName,
} from "@/lib/slide-layout";
import {
  findBlockOffset,
  replaceSlideChunk,
  setChunkLayout,
  slideSourceChunks,
  splitSlides,
} from "@/lib/slides";
import { proseStats } from "@/lib/notes";
import {
  emptyHistory,
  recordEdit,
  redoEdit,
  undoEdit,
  type WorkbenchHistory,
} from "@/lib/workbench-history";

type Props = {
  source: string;
  title: string;
  features: MdFeatures;
  autoLayout?: boolean;
  initialIndex?: number;
  onChange: (source: string) => void;
  onClose: () => void;
  onPresent: () => void;
};

/* The slide workbench: one fixed 16:9 slide, the full Markdown of
   exactly that slide below it, and a layout picker that only
   offers layouts fitting the content. Editing rewrites one source
   chunk; every other byte of the note stays where it was. */
export function SlideWorkbench({
  source,
  title,
  features,
  autoLayout = true,
  initialIndex = 0,
  onChange,
  onClose,
  onPresent,
}: Props) {
  const chunks = useMemo(() => slideSourceChunks(source), [source]);
  const slides = useMemo(() => splitSlides(source, autoLayout), [source, autoLayout]);
  const [index, setIndex] = useState(initialIndex);
  const [showAll, setShowAll] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [history, setHistory] = useState<WorkbenchHistory>(emptyHistory);
  const historyRef = useRef(history);
  historyRef.current = history;
  const sourceRef = useRef(source);
  sourceRef.current = source;

  const safeIndex = Math.min(Math.max(index, 0), Math.max(chunks.length - 1, 0));
  const chunk = chunks[safeIndex];

  /* Controlled draft, synced from outside only. The textarea used
     to be uncontrolled (defaultValue + remount key): after a split
     or an undo the chunk changed under it while the textarea kept
     showing the old text, and the next keystroke wrote that stale
     text back over the new chunk. Now the draft is state; edits
     emit through onChange, and any chunk change that is not the
     echo of our own last emission (layout, split, undo, slide
     switch) replaces the draft. */
  const [draft, setDraft] = useState<{ index: number; text: string } | null>(null);
  const emittedChunkRef = useRef<string | null>(null);
  const draftText = draft && draft.index === safeIndex ? draft.text : (chunk?.raw ?? "");
  useEffect(() => {
    if (!chunk) return;
    // The typed draft is authoritative for its slide. While the
    // workbench is open the source only changes through this
    // component, and every genuine outside change (layout, split,
    // undo, redo) explicitly drops the draft to null; a slide
    // switch changes the index. So a draft for the current slide
    // is never replaced by the chunk's echo — that echo is a
    // trimmed/guard-padded variant of the exact user text, and
    // syncing against it ate the newline and the space after a
    // bullet dash typed at the end of the last line, gluing
    // "- Gamma point three\n- Delta" into one line.
    if (draft?.index === safeIndex) return;
    setDraft({ index: safeIndex, text: chunk.raw });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chunk?.raw, safeIndex]);

  /** Emit a whole-source change, recording undo. `burst` coalesces
   *  typing; discrete actions pass null and always record. */
  const emit = (next: string, burst: string | null, syncDraft = false) => {
    if (next === sourceRef.current) return;
    setHistory((h) => recordEdit(h, sourceRef.current, burst, Date.now()));
    if (syncDraft) {
      // Layout/split rewrite the chunk itself: drop the draft so
      // the textarea shows the new chunk text, directive included.
      emittedChunkRef.current = null;
      setDraft(null);
    } else {
      const nextChunk = slideSourceChunks(next)[safeIndex];
      emittedChunkRef.current = nextChunk?.raw ?? null;
    }
    onChange(next);
  };

  const undo = () => {
    const step = undoEdit(historyRef.current, sourceRef.current);
    if (!step) return;
    setHistory(step.history);
    emittedChunkRef.current = null;
    setDraft(null);
    onChange(step.source);
  };
  const redo = () => {
    const step = redoEdit(historyRef.current, sourceRef.current);
    if (!step) return;
    setHistory(step.history);
    emittedChunkRef.current = null;
    setDraft(null);
    onChange(step.source);
  };
  const slide = slides[Math.min(safeIndex, slides.length - 1)];
  const candidates = useMemo(
    () => (chunk ? layoutCandidates(chunk.raw) : []),
    [chunk?.raw], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const autoClassified = useMemo(
    () => (chunk ? classifySlide(setChunkLayout(chunk.raw, chunk.mode, "auto"), autoLayout) : null),
    [chunk?.raw, chunk?.mode, autoLayout], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const directive = slide?.classified.directive;
  const long = !!slide?.classified.long;
  const warnings = useMemo(() => {
    const all = [...(slide?.classified.warnings ?? [])];
    if (long && !all.some((w) => /long/i.test(w))) {
      all.push("Too long for 16:9 at readable size — split it with ---.");
    }
    return [...new Set(all)];
  }, [slide, long]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      // Workbench undo covers typing, layout directives and
      // splits alike; the main editor keeps its native stack,
      // untouched, for when the workbench closes.
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose]);

  if (!chunk || !slide || !autoClassified) return null;

  const chooseLayout = (layout: SlideLayoutName | "auto") => {
    emit(
      replaceSlideChunk(source, safeIndex, setChunkLayout(chunk.raw, chunk.mode, layout)),
      null,
      true,
    );
  };

  const splitAtCursor = () => {
    const ta = textareaRef.current;
    const at = ta?.selectionStart ?? draftText.length;
    const insert = chunk.mode === "titles" ? "\n\n## New slide\n\n" : "\n\n---\n\n## New slide\n\n";
    emit(
      replaceSlideChunk(source, safeIndex, draftText.slice(0, at) + insert + draftText.slice(at)),
      null,
      true,
    );
  };

  /* Click a block on the slide, land on its Markdown below. The
     slide itself is never contenteditable — the text stays the
     single source of truth. */
  const onSlideClick = (e: React.MouseEvent) => {
    // A click places the caret; it never navigates. Links on the
    // slide are content to edit here, not doors to walk through.
    // This runs in the capture phase: PreviewLink stops click
    // propagation in the bubble phase, so a bubble handler here
    // never saw heading-anchor clicks and the browser followed
    // the #slug hash (URL change + underlined heading). Capture
    // first, swallow every anchor, then place the caret.
    if ((e.target as HTMLElement).closest("a")) {
      e.preventDefault();
      e.stopPropagation();
    }
    const el = (e.target as HTMLElement).closest(
      "h1,h2,h3,h4,p,li,blockquote,pre,td,th,figcaption,.slide-subtitle",
    );
    const text = el?.textContent?.trim().replace(/\s+/g, " ");
    const ta = textareaRef.current;
    if (!el || !text || !ta) return;
    let at = findBlockOffset(draftText, text);
    if (at < 0) return;
    // Paragraphs (the title slide's subtitle included) map the
    // click point itself, not just the block start: the caret
    // lands on the subtitle's own Markdown line, at the clicked
    // character, instead of wherever a previous click left it.
    const range = document.caretRangeFromPoint?.(e.clientX, e.clientY);
    if (range && el.contains(range.startContainer) && el.closest("p,.slide-subtitle")) {
      const before = document.createRange();
      before.selectNodeContents(el);
      before.setEnd(range.startContainer, range.startOffset);
      const prefix = before.toString().replace(/\s+/g, " ").length;
      at = Math.min(at + prefix, draftText.length);
    }
    ta.focus();
    // Caret only, no selection: typing after a click inserts at
    // the block instead of replacing the whole line.
    ta.setSelectionRange(at, at);
    const lineHeight = 20;
    const linesBefore = ta.value.slice(0, at).split("\n").length - 1;
    ta.scrollTop = Math.max(0, linesBefore * lineHeight - 60);
  };

  // Long layouts are not "fitting" (see layoutCandidates); the one
  // currently in force stays visible with its warning so the
  // selection never silently disappears from the picker.
  const fitting = candidates.filter((c) => c.possible || directive === c.layout);
  const unfitting = candidates.filter((c) => !c.possible && directive !== c.layout);

  return (
    <section
      className="fixed inset-0 z-[70] overflow-y-auto bg-background text-foreground"
      aria-label="Slide workbench"
    >
      <header className="sticky top-0 z-10 border-b border-border bg-surface px-4 py-3">
        {/* Mobile: title/meta get the full width on their own rows
            and the controls sit below — sharing one row truncated
            the title to "Slide workb…" and wrapped the meta over
            four lines at 402px. */}
        <div className="mx-auto flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <div className="min-w-0">
            <div className="break-words text-sm font-semibold tracking-tight">
              Slide workbench · {title}
            </div>
            <div className="text-[11px] leading-4 text-muted-foreground">
              Fixed 16:9 · slide {safeIndex + 1} of {chunks.length} · layout{" "}
              {directive && directive !== "auto" ? directive : `auto · ${autoClassified.layout}`}
              {long ? " · too long for 16:9" : ""}
              <span className="hidden sm:inline"> · {proseStats(source).words} words</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:ml-auto">
            <button
              onClick={undo}
              disabled={history.past.length === 0}
              title="Undo (Ctrl/⌘ Z)"
              className="rounded-full bg-muted px-3 py-1.5 text-xs font-medium hover:bg-accent disabled:opacity-40"
            >
              Undo
            </button>
            <button
              onClick={redo}
              disabled={history.future.length === 0}
              title="Redo (Ctrl/⌘ Shift Z)"
              className="rounded-full bg-muted px-3 py-1.5 text-xs font-medium hover:bg-accent disabled:opacity-40"
            >
              Redo
            </button>
            <button
              onClick={onPresent}
              className="rounded-full bg-muted px-3.5 py-1.5 text-xs font-medium hover:bg-accent"
            >
              Present
            </button>
            <button
              onClick={onClose}
              className="ml-auto rounded-full bg-foreground px-3.5 py-1.5 text-xs font-medium text-background hover:opacity-90 sm:ml-0"
            >
              Done
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-4 px-4 py-4 lg:grid-cols-[176px_minmax(0,1fr)_300px]">
        {/* Filmstrip */}
        <nav
          aria-label="Slides"
          className="scroll-clean flex gap-3 overflow-x-auto pb-1 lg:max-h-[calc(100dvh-7rem)] lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden lg:pr-1"
        >
          {slides.map((s, i) => (
            <button
              key={i}
              onClick={() => setIndex(i)}
              aria-current={i === safeIndex ? "true" : undefined}
              className="w-36 shrink-0 text-left lg:w-full"
            >
              <div
                style={{ aspectRatio: "16 / 9" }}
                className={`sheet relative w-full overflow-hidden rounded-xl ${
                  i === safeIndex ? "shadow-[inset_0_0_0_2px_var(--primary)]" : ""
                }`}
              >
                <div className="pointer-events-none absolute inset-0 bg-surface" aria-hidden>
                  <ScaledSlide body={s.body} classified={s.classified} features={features} thumb />
                </div>
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 px-0.5 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                <span className="tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                <span className="min-w-0 truncate normal-case tracking-normal text-foreground/75">
                  {s.title}
                </span>
                {s.classified.long && <span className="ml-auto shrink-0 normal-case">long</span>}
              </div>
            </button>
          ))}
        </nav>

        {/* Slide + its Markdown */}
        <div className="min-w-0">
          <div className="rounded-3xl bg-muted/60 p-3 sm:p-5">
            <div
              className="sheet zet-workbench-slide relative mx-auto w-full overflow-hidden rounded-2xl bg-surface shadow-soft"
              style={{ aspectRatio: "16 / 9", maxHeight: "min(56dvh, 630px)" }}
              onClickCapture={onSlideClick}
              title="Click a block to find its Markdown below"
            >
              <ScaledSlide
                body={slide.body}
                classified={slide.classified}
                features={features}
                thumb
              />
            </div>
            <div className="mx-auto mt-2 flex max-w-full items-center justify-between text-[11px] text-muted-foreground">
              <span>16:9 · click a block to edit its text below</span>
              <span className="tabular-nums">
                {safeIndex + 1} / {chunks.length}
              </span>
            </div>
          </div>

          {warnings.length > 0 && (
            <div className="mt-3 rounded-2xl border border-primary/30 bg-primary/[0.06] px-4 py-3 text-[13px]">
              {warnings.map((w) => (
                <p key={w} className="leading-5">
                  {w}
                </p>
              ))}
              {long && (
                <button
                  onClick={splitAtCursor}
                  className="mt-2 rounded-full bg-foreground px-3 py-1 text-xs font-medium text-background hover:opacity-90"
                >
                  Split at cursor
                </button>
              )}
            </div>
          )}

          <label
            htmlFor="slide-workbench-markdown"
            className="mb-1.5 mt-4 block text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground"
          >
            Markdown of this slide
          </label>
          <textarea
            id="slide-workbench-markdown"
            ref={textareaRef}
            value={draftText}
            onChange={(e) => {
              setDraft({ index: safeIndex, text: e.target.value });
              emit(replaceSlideChunk(source, safeIndex, e.target.value), `type:${safeIndex}`);
            }}
            spellCheck={false}
            aria-label={`Markdown of slide ${safeIndex + 1}`}
            style={{ fontVariantLigatures: "none" }}
            className="scroll-clean h-56 w-full resize-y rounded-2xl border border-border bg-surface px-4 py-3 font-mono text-[13px] leading-5 outline-none focus:border-primary/50"
          />
          <p className="mt-1.5 text-[11px] leading-4 text-muted-foreground">
            Directives and speaker notes live in this text and travel with it. Other slides are
            untouched.
          </p>
        </div>

        {/* Layout picker */}
        <aside aria-label="Layout picker" className="min-w-0">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold tracking-tight">Layout</h2>
            <span className="text-[11px] text-muted-foreground">only fitting layouts</span>
          </div>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-1 xl:grid-cols-2">
            <LayoutCard
              label={`Auto · ${autoClassified.layout}`}
              reason="Follows the content; no directive in the text."
              classified={autoClassified}
              features={features}
              selected={!directive || directive === "auto"}
              onClick={() => chooseLayout("auto")}
            />
            {fitting.map((c) => (
              <LayoutCard
                key={c.layout}
                label={c.layout}
                reason={c.reason}
                classified={c.classified}
                features={features}
                selected={directive === c.layout}
                warning={c.classified.long ? "too long" : undefined}
                onClick={() => chooseLayout(c.layout)}
              />
            ))}
          </div>
          {unfitting.length > 0 && (
            <>
              <button
                onClick={() => setShowAll((v) => !v)}
                aria-expanded={showAll}
                className="mt-3 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                {showAll ? "Hide all layouts" : `All layouts (${unfitting.length} do not fit)`}
              </button>
              {showAll && (
                <ul className="mt-2 space-y-1.5">
                  {unfitting.map((c) => (
                    <li
                      key={c.layout}
                      className="rounded-xl bg-muted/50 px-3 py-2 text-[12px] text-muted-foreground"
                    >
                      <span className="font-medium text-foreground/70">{c.layout}</span> —{" "}
                      {c.reason}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </aside>
      </div>
    </section>
  );
}

const LayoutCard = memo(function LayoutCard({
  label,
  reason,
  classified,
  features,
  selected,
  warning,
  onClick,
}: {
  label: string;
  reason: string;
  classified: ClassifiedSlide;
  features: MdFeatures;
  selected: boolean;
  warning?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={selected}
      title={reason}
      className={`block w-full rounded-2xl border p-1.5 text-left zet-trans hover:border-primary/50 ${
        selected ? "border-primary bg-primary/[0.06]" : "border-border bg-surface"
      }`}
    >
      <div
        style={{ aspectRatio: "16 / 9" }}
        className="relative w-full overflow-hidden rounded-xl bg-surface"
      >
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <ScaledSlide body={classified.body} classified={classified} features={features} thumb />
        </div>
      </div>
      <div className="flex items-baseline justify-between gap-2 px-1 pb-0.5 pt-1.5">
        <span className="truncate text-[12px] font-medium">{label}</span>
        {warning && <span className="shrink-0 text-[10px] text-muted-foreground">{warning}</span>}
      </div>
    </button>
  );
});
