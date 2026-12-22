import { MarkdownPreview } from "./MarkdownPreview";
import type { MdFeatures } from "@/lib/md-features";
import { Chart } from "./Chart";
import { chartFromTable, parseChartData } from "@/lib/chart";
import type { ClassifiedSlide, SlideBlock } from "@/lib/slide-layout";

// Zone renderer for auto-layout slides, on the same 1120×630 design
// size as the centred stack. Every zone renders its exact source
// slice through the real markdown pipeline, so maths, diagrams,
// code highlighting and task checkboxes exist exactly once.

function Blocks({
  blocks,
  features,
  className = "",
}: {
  blocks: SlideBlock[];
  features: MdFeatures;
  className?: string;
}) {
  if (!blocks.length) return null;
  return (
    <div className={className}>
      {blocks.map((b, i) => (
        <MarkdownPreview key={i} source={b.source} features={features} />
      ))}
    </div>
  );
}

function Title({
  slide,
  features,
  className = "",
}: {
  slide: ClassifiedSlide;
  features: MdFeatures;
  className?: string;
}) {
  if (!slide.title) return null;
  return (
    <div className={className}>
      <MarkdownPreview source={slide.title.source} features={features} />
    </div>
  );
}

export function SlideLayout({ slide, features }: { slide: ClassifiedSlide; features: MdFeatures }) {
  const style = { "--slide-scale": slide.scale } as React.CSSProperties;
  const img = slide.image;

  switch (slide.layout) {
    case "blank":
      return <div className="slide-layout slide-blank" style={style} aria-label="Blank slide" />;

    case "title":
      return (
        <div className="slide-layout slide-title" style={style}>
          <Title slide={slide} features={features} />
          <Blocks blocks={slide.main} features={features} className="slide-subtitle" />
        </div>
      );

    case "image-full":
      return (
        <div className="slide-layout slide-image-full" style={style}>
          {img && (
            <div className="slide-image-full-img">
              <MarkdownPreview source={img.source} features={features} />
            </div>
          )}
          {slide.overlay.length > 0 && (
            <>
              <div className="slide-image-full-scrim" aria-hidden="true" />
              <div className="slide-image-full-overlay">
                <Blocks blocks={slide.overlay} features={features} />
              </div>
            </>
          )}
        </div>
      );

    case "split-left":
    case "split-right": {
      const textWithTitle = (
        <div className="slide-split-text">
          {slide.title && slide.main.includes(slide.title) ? (
            <Blocks blocks={slide.main} features={features} className="slide-split-body" />
          ) : (
            <>
              <Title slide={slide} features={features} />
              <Blocks blocks={slide.main} features={features} className="slide-split-body" />
            </>
          )}
        </div>
      );
      const image = (
        <figure className="slide-split-image">
          {img && <MarkdownPreview source={img.source} features={features} />}
          {img?.image?.caption && <figcaption>{img.image.caption}</figcaption>}
        </figure>
      );
      return (
        <div className="slide-layout slide-split" style={style}>
          {slide.layout === "split-left" ? (
            <>
              {image}
              {textWithTitle}
            </>
          ) : (
            <>
              {textWithTitle}
              {image}
            </>
          )}
        </div>
      );
    }

    case "two-column":
      return (
        <div className="slide-layout slide-two-column" style={style}>
          <Title slide={slide} features={features} className="slide-zone-title" />
          <div className="slide-columns">
            <Blocks
              blocks={slide.columns?.[0] ?? []}
              features={features}
              className="slide-column"
            />
            <Blocks
              blocks={slide.columns?.[1] ?? []}
              features={features}
              className="slide-column"
            />
          </div>
        </div>
      );

    case "quote":
      return (
        <div className="slide-layout slide-quote" style={style}>
          {slide.title && <Title slide={slide} features={features} className="slide-eyebrow" />}
          <Blocks blocks={slide.main} features={features} className="slide-quote-body" />
        </div>
      );

    case "chart": {
      const chartBlock = slide.main.find((b) => b.kind === "chart" || b.kind === "table");
      const data = chartBlock
        ? chartBlock.kind === "chart"
          ? parseChartData(chartBlock.text)
          : chartFromTable(chartBlock.rows)
        : null;
      return (
        <div className="slide-layout slide-chart" style={style}>
          <Title slide={slide} features={features} className="slide-zone-title" />
          {data ? (
            <Chart data={data} />
          ) : (
            <Blocks
              blocks={slide.main.filter((b) => b !== slide.title)}
              features={features}
              className="slide-zone-body"
            />
          )}
        </div>
      );
    }

    case "code":
    case "table":
    case "list":
    case "title-text":
      return (
        <div className={`slide-layout slide-${slide.layout}`} style={style}>
          <Title slide={slide} features={features} className="slide-zone-title" />
          <Blocks
            blocks={slide.main.filter((b) => b !== slide.title)}
            features={features}
            className="slide-zone-body"
          />
        </div>
      );

    default:
      // stack is rendered by ScaledSlide's centred flow, not here.
      return (
        <div className="slide-layout slide-title-text" style={style}>
          <Blocks blocks={slide.main} features={features} />
        </div>
      );
  }
}
