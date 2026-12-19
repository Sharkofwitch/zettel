import { memo, useEffect, useRef, useState } from "react";
import {
  getImageMeta,
  isZettelImageUrl,
  peekBlobUrl,
  peekImageMeta,
  resolveToBlobUrl,
  zettelHashFromUrl,
} from "@/lib/image-store";

// Renders an <img> that never flickers:
//
// - A zettel://img/<hash> reference resolves through a synchronous
//   cache first. Remounts (mode switch, slide change, overview)
//   paint the image on the first frame; only a genuinely cold
//   image waits, and it waits in a calm reserved box — no pulse,
//   no spinner, no broken icon.
// - The reserved box has the image's exact aspect ratio, from the
//   ratio attribute measured at insert time, else from stored
//   metadata, else from the loaded image itself, kept for the
//   life of the element. Text below never jumps.
// - The element is memoised and its src never changes identity
//   for the same reference, so typing around it cannot remount
//   or re-decode it.
// SVG renders only through <img>, so script inside it never runs.

// Natural dimensions learned from a loaded image, kept for the
// session: a remount then reserves the exact box from frame one
// instead of falling back to the default placeholder ratio.
const learnedAspect = new Map<string, string>();
export const ZettelImage = memo(function ZettelImage(
  props: React.ImgHTMLAttributes<HTMLImageElement> & {
    "data-zet-ratio"?: string;
  },
) {
  const { src, alt, style, ...rest } = props;
  const ratioAttr = (rest as any)["data-zet-ratio"] as string | undefined;
  delete (rest as any)["data-zet-ratio"];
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
  const [aspect, setAspect] = useState<string | undefined>(() => {
    if (ratioAttr) {
      const m = ratioAttr.match(/^(\d+)x(\d+)$/);
      if (m) return `${m[1]} / ${m[2]}`;
    }
    if (hash) {
      const meta = peekImageMeta(hash);
      if (meta?.width && meta?.height) return `${meta.width} / ${meta.height}`;
    }
    if (typeof src === "string") return learnedAspect.get(src);
    return undefined;
  });
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Keep state in step when the reference itself changes (replace
  // image), without ever blanking a same-reference re-render.
  const lastSrc = useRef(src);
  if (lastSrc.current !== src) {
    lastSrc.current = src;
    setMissing(false);
    setLoadError(false);
    setLoaded(false);
    const m = ratioAttr?.match(/^(\d+)x(\d+)$/);
    setAspect(
      m ? `${m[1]} / ${m[2]}` : typeof src === "string" ? learnedAspect.get(src) : undefined,
    );
    setResolved(
      typeof src === "string"
        ? isZettelImageUrl(src)
          ? peekBlobUrl(src)
          : src
        : undefined,
    );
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
    if (!aspect && hash && !peekImageMeta(hash)) {
      getImageMeta(hash)
        .then((meta) => {
          if (!cancelled && meta?.width && meta?.height) {
            setAspect(`${meta.width} / ${meta.height}`);
          }
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
    // aspect is read once for the cold path; re-running on its
    // change would re-resolve for no reason.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, hash]);

  // Unknown dimensions (a linked URL image on first load) still
  // reserve a calm default box — 3/2 at column width — instead
  // of collapsing to 0×0 and shoving the text below when the
  // image arrives. Once loaded, the exact ratio takes over.
  const reserving = !aspect && !loaded && !missing && !loadError;
  const mergedStyle: React.CSSProperties = {
    imageOrientation: "from-image",
    aspectRatio: aspect ?? "3 / 2",
    objectFit: "cover" as const,
    ...(reserving
      ? {
          display: "block" as const,
          width: style?.width ?? "100%",
          maxWidth: "100%",
          background: "color-mix(in oklab, var(--muted) 55%, transparent)",
          borderRadius: 14,
        }
      : {}),
    ...style,
    // The reserved ratio must win over a caller's height:auto
    // until the real dimensions are known.
    ...(reserving ? { height: undefined } : {}),
  };

  if (missing || loadError) {
    const name =
      typeof src === "string" && !isZettelImageUrl(src)
        ? src.split(/[?#]/)[0].split("/").pop() || src
        : undefined;
    return (
      <span
        className="zet-img-missing"
        style={mergedStyle}
        role="img"
        aria-label={alt || "image"}
        {...(rest as any)}
      >
        {loadError
          ? `Image could not load${alt ? `: ${alt}` : ""}${name ? ` (${name})` : ""} — check the address or the server.`
          : `Image missing${alt ? `: ${alt}` : ""} — it lives on another device.`}
      </span>
    );
  }

  if (reserving && resolved) {
    // Unknown dimensions: reserve the box with a wrapper, not
    // with the <img> itself. A replaced element with no
    // intrinsic size collapses to 0×0 in some engines despite
    // aspect-ratio + width (the figure CSS height:auto wins),
    // and the text below then jumps by the full image height
    // when it arrives. The wrapper holds 3/2 at column width;
    // the image loads invisibly inside and takes over with its
    // exact ratio on load.
    const { onClick, className, title } = rest as any;
    return (
      <span
        className={className}
        title={title}
        onClick={onClick}
        data-line={(rest as any)["data-line"]}
        style={{
          ...mergedStyle,
          position: "relative",
          display: "block",
          overflow: "hidden",
        }}
      >
        <img
          src={resolved}
          alt={alt}
          loading="lazy"
          decoding="async"
          draggable={false}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: 0,
          }}
          onLoad={(e) => {
            const el = e.currentTarget;
            setLoaded(true);
            if (el.naturalWidth > 0 && el.naturalHeight > 0) {
              const exact = `${el.naturalWidth} / ${el.naturalHeight}`;
              if (typeof src === "string") learnedAspect.set(src, exact);
              setAspect(exact);
            }
            (rest as any).onLoad?.(e);
          }}
          onError={() => setLoadError(true)}
        />
      </span>
    );
  }

  if (!resolved) {
    // Cold image, first paint only. Keep the zettel:// reference
    // in the markup: static export rendering has no effects, and
    // the exporter inlines images by finding exactly this src.
    // The box is calm and exactly proportioned — nothing pulses.
    return (
      <img
        src={typeof src === "string" ? src : undefined}
        alt={alt}
        className="zet-img-pending"
        style={mergedStyle}
        {...rest}
      />
    );
  }

  const local =
    resolved.startsWith("blob:") || resolved.startsWith("data:");
  return (
    <img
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
      onLoad={(e) => {
        const el = e.currentTarget;
        setLoaded(true);
        if (el.naturalWidth > 0 && el.naturalHeight > 0) {
          const exact = `${el.naturalWidth} / ${el.naturalHeight}`;
          if (typeof src === "string") learnedAspect.set(src, exact);
          if (!aspect) setAspect(exact);
        }
        (rest as any).onLoad?.(e);
      }}
      onError={() => setLoadError(true)}
    />
  );
});
