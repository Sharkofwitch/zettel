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
    return undefined;
  });
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Keep state in step when the reference itself changes (replace
  // image), without ever blanking a same-reference re-render.
  const lastSrc = useRef(src);
  if (lastSrc.current !== src) {
    lastSrc.current = src;
    setMissing(false);
    setLoadError(false);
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

  const mergedStyle: React.CSSProperties = {
    imageOrientation: "from-image",
    ...(aspect ? { aspectRatio: aspect, objectFit: "cover" as const } : {}),
    ...style,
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
        if (!aspect && el.naturalWidth > 0 && el.naturalHeight > 0) {
          setAspect(`${el.naturalWidth} / ${el.naturalHeight}`);
        }
        (rest as any).onLoad?.(e);
      }}
      onError={() => setLoadError(true)}
    />
  );
});
