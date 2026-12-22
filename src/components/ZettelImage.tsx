import { memo, useEffect, useRef, useState } from "react";
import {
  isZettelImageUrl,
  peekBlobUrl,
  peekImageMeta,
  resolveToBlobUrl,
  zettelHashFromUrl,
} from "@/lib/image-store";
import { ratioCss } from "@/lib/image-syntax";

// Renders an <img> that never flickers and never moves the page:
//
// - A zettel://img/<hash> reference resolves through a synchronous
//   cache first. Remounts (mode switch, slide change, overview)
//   paint the image on the first frame; only a genuinely cold
//   image waits, and it waits in a calm reserved box — no pulse,
//   no spinner, no broken icon.
// - Known dimensions (the ratio attribute measured at insert
//   time, or stored metadata available on first paint) reserve
//   the exact box. Every insert path measures: file, drop,
//   paste, URL embed and URL link all write ratio= into the
//   text, so inserted images always show at natural proportion.
// - Unknown dimensions (a hand-typed URL) cannot show at
//   natural proportion AND keep the page still: the true ratio
//   only exists after load, so any box that later becomes exact
//   moves everything below it — panorama and portrait worst.
//   Those images get a deliberate editorial plate instead: a
//   fixed 3/2 box, the whole image contained inside it, never
//   cropped, identical before load, after load, on remount and
//   on error. The page never jumps; the whitespace around a
//   panorama or portrait is the plate, not an accident. Adding
//   ratio=WIDTHxHEIGHT to the attribute block opts back into
//   natural proportion.
// - The element is memoised and its src never changes identity
//   for the same reference, so typing around it cannot remount
//   or re-decode it.
// SVG renders only through <img>, so script inside it never runs.

function knownAspect(ratioAttr: string | undefined, hash: string | undefined): string | undefined {
  const fromAttr = ratioCss(ratioAttr);
  if (fromAttr) return fromAttr;
  if (hash) {
    const meta = peekImageMeta(hash);
    if (meta?.width && meta?.height) return `${meta.width} / ${meta.height}`;
  }
  return undefined;
}

// The missing/plate states render a <span>, the loaded state an
// <img>, and the remaining props are spread onto whichever element
// shows — so shared handlers must accept both element types.
type ZettelImageProps = React.ImgHTMLAttributes<HTMLImageElement> &
  React.HTMLAttributes<HTMLSpanElement> & {
    "data-zet-ratio"?: string;
    "data-line"?: number;
  };

export const ZettelImage = memo(function ZettelImage(props: ZettelImageProps) {
  const { src, alt, style, "data-zet-ratio": ratioAttr, "data-line": dataLine, ...rest } = props;
  const hash =
    typeof src === "string" && isZettelImageUrl(src)
      ? zettelHashFromUrl(src)
      : undefined;

  const [resolved, setResolved] = useState<string | undefined>(() =>
    typeof src === "string"
      ? isZettelImageUrl(src)
        ? peekBlobUrl(src)
        : src
      : undefined,
  );
  const [missing, setMissing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  // Fixed at first paint for a given reference. Learning the
  // ratio on load and applying it then is exactly the layout
  // shift this component exists to prevent, so aspect never
  // changes after mount.
  const [aspect, setAspect] = useState<string | undefined>(() => knownAspect(ratioAttr, hash));
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Keep state in step when the reference itself changes (replace
  // image), without ever blanking a same-reference re-render. A
  // hand-edited ratio on the same reference also takes effect at
  // once: the writer just declared the box, so reserving it is
  // their intent, not a layout shift. The <img> elements below
  // are keyed by the resolved source, so a replacement never
  // keeps showing the old bitmap while the new one loads — the
  // calm plate stands in its exact box instead.
  const lastSrc = useRef(src);
  const lastRatio = useRef(ratioAttr);
  if (lastSrc.current !== src) {
    lastSrc.current = src;
    lastRatio.current = ratioAttr;
    setMissing(false);
    setLoadError(false);
    setAspect(knownAspect(ratioAttr, hash));
    setResolved(
      typeof src === "string"
        ? isZettelImageUrl(src)
          ? peekBlobUrl(src)
          : src
        : undefined,
    );
  } else if (lastRatio.current !== ratioAttr) {
    lastRatio.current = ratioAttr;
    setAspect(knownAspect(ratioAttr, hash));
  }

  useEffect(() => {
    let cancelled = false;
    if (typeof src !== "string" || !isZettelImageUrl(src)) return;
    if (!peekBlobUrl(src)) {
      resolveToBlobUrl(src).then((u) => {
        if (cancelled) return;
        if (u) setResolved(u);
        else setMissing(true);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [src, hash]);

  const plate = !aspect;
  const boxStyle: React.CSSProperties = {
    display: "block",
    width: style?.width ?? "100%",
    maxWidth: "100%",
    marginInline: style?.marginInline,
    aspectRatio: aspect ?? "3 / 2",
    boxSizing: "border-box",
  };

  if (missing || loadError) {
    const name =
      typeof src === "string" && !isZettelImageUrl(src)
        ? src.split(/[?#]/)[0].split("/").pop() || src
        : undefined;
    return (
      <span
        className="zet-img-missing"
        style={boxStyle}
        role="img"
        aria-label={alt || "image"}
        {...rest}
        data-line={dataLine}
      >
        {loadError
          ? `Image could not load${alt ? `: ${alt}` : ""}${name ? ` (${name})` : ""} — check the address or the server.`
          : `Image missing${alt ? `: ${alt}` : ""} — it lives on another device.`}
      </span>
    );
  }

  if (plate) {
    // The plate is a wrapper, not the <img> itself: a replaced
    // element with no intrinsic size can collapse despite
    // aspect-ratio + width, and the text below then jumps by
    // the full image height when it arrives. The wrapper holds
    // 3/2 at column width from the first frame; the image is
    // contained whole inside it, before and after load alike.
    // Static export rendering has no effects and no load event,
    // so the image is never opacity-gated: it paints over the
    // calm plate surface when it arrives, in the app and in
    // exported HTML alike. A cold zettel:// reference stays in
    // the markup so the exporter can inline it by src.
    const { onClick, className, title } = rest;
    const local = resolved?.startsWith("blob:") || resolved?.startsWith("data:");
    return (
      <span
        className={`zet-img-plate${className ? ` ${className}` : ""}`}
        title={title}
        onClick={onClick}
        data-line={dataLine}
        style={{
          ...boxStyle,
          position: "relative",
          overflow: "hidden",
          background: "color-mix(in oklab, var(--muted) 55%, transparent)",
          borderRadius: 14,
        }}
      >
        <img
          key={resolved ?? (typeof src === "string" ? src : "none")}
          src={resolved ?? (typeof src === "string" ? src : undefined)}
          alt={alt}
          loading={local ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "contain",
            imageOrientation: "from-image",
            color: "transparent",
            fontSize: 0,
          }}
          onLoad={resolved ? rest.onLoad : undefined}
          onError={resolved ? () => setLoadError(true) : undefined}
        />
      </span>
    );
  }

  const mergedStyle: React.CSSProperties = {
    imageOrientation: "from-image",
    aspectRatio: aspect,
    objectFit: "cover" as const,
    // The calm plate surface behind the bitmap: while a
    // replacement loads, this — not the old photo — is what shows.
    background: "color-mix(in oklab, var(--muted) 55%, transparent)",
    borderRadius: 14,
    ...style,
  };

  if (!resolved) {
    // Cold image, first paint only. Keep the zettel:// reference
    // in the markup: static export rendering has no effects, and
    // the exporter inlines images by finding exactly this src.
    // The box is calm and exactly proportioned — nothing pulses.
    return (
      <img
        key={typeof src === "string" ? src : "none"}
        src={typeof src === "string" ? src : undefined}
        alt={alt}
        className="zet-img-pending"
        style={mergedStyle}
        {...rest}
        data-line={dataLine}
      />
    );
  }

  const local = resolved.startsWith("blob:") || resolved.startsWith("data:");
  return (
    <img
      key={resolved}
      ref={imgRef}
      src={resolved}
      alt={alt}
      // Local images are already on the device: eager + async
      // decode paints them with the surrounding text. Linked
      // images load lazily, but into their reserved box.
      loading={local ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      style={mergedStyle}
      {...rest}
      data-line={dataLine}
      onError={() => setLoadError(true)}
    />
  );
});
