import { useEffect, useMemo, useState } from "react";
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
  const chunks = explicit.length > 1 ? explicit : source.split(/\n(?=#{1,2}\s+)/g).map((s) => s.trim()).filter(Boolean);
  const slides = (chunks.length ? chunks : [source]).map((body, i) => ({
    title: body.match(/^#{1,3}\s+(.+)$/m)?.[1]?.trim() || `Slide ${i + 1}`,
    body,
  }));
  return slides.length ? slides : [{ title: "Untitled", body: "# Untitled" }];
}

export function PresentationMode({ source, filename, features, onClose }: Props) {
  const slides = useMemo(() => splitSlides(source), [source]);
  const [index, setIndex] = useState(0);
  const active = slides[Math.min(index, slides.length - 1)];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") setIndex((i) => Math.min(slides.length - 1, i + 1));
      if (e.key === "ArrowLeft" || e.key === "PageUp") setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [slides.length, onClose]);

  return (
    <section className="fixed inset-0 z-[70] bg-background text-foreground">
      <div className="flex h-full flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-surface/90 px-3 backdrop-blur sm:px-5">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold tracking-tight">Presentation</div>
            <div className="truncate text-[11px] text-muted-foreground">{filename.replace(/\.md$/i, "")} · {slides.length} slides</div>
          </div>
          <div className="flex items-center gap-2">
            <button className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted" onClick={() => window.print()}>Print</button>
            <button className="rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background hover:opacity-90" onClick={onClose}>Close</button>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[210px_1fr]">
          <aside className="scroll-clean order-2 flex gap-2 overflow-x-auto border-t border-border bg-muted/25 p-2 md:order-1 md:block md:overflow-y-auto md:border-r md:border-t-0">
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
            <div className="present-frame">
              <article className="present-slide scroll-clean overflow-y-auto">
                <MarkdownPreview source={active.body} features={features} />
              </article>
              <div className="present-count">{index + 1} / {slides.length}</div>
            </div>
            <div className="mt-3 flex items-center gap-2 md:mt-4">
              <button className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted" onClick={() => setIndex((i) => Math.max(0, i - 1))}>Previous</button>
              <button className="rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background hover:opacity-90" onClick={() => setIndex((i) => Math.min(slides.length - 1, i + 1))}>Next</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}