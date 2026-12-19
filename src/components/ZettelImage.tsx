import { useEffect, useState } from "react";
import {
  getImageMeta,
  isZettelImageUrl,
  resolveToBlobUrl,
  zettelHashFromUrl,
} from "@/lib/image-store";

// Renders an <img>. A zettel://img/<hash> reference resolves to a
// blob URL from the IndexedDB image store. The reserved aspect
// ratio comes from stored metadata, so text never jumps when the
// image lands; a missing image is a labelled placeholder carrying
// its alt text, never a silent grey bar. SVG renders only through
// <img>, so script inside it can never run.
export function ZettelImage(props: React.ImgHTMLAttributes<HTMLImageElement>) {
  const { src, alt, style, ...rest } = props;
  const [resolved, setResolved] = useState<string | undefined>(
    typeof src === "string" && !isZettelImageUrl(src) ? src : undefined,
  );
  const [missing, setMissing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [aspect, setAspect] = useState<string | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    if (typeof src !== "string") return;
    if (!isZettelImageUrl(src)) { setResolved(src); setMissing(false); setLoadError(false); return; }
    setResolved(undefined);
    setMissing(false);
    resolveToBlobUrl(src).then((u) => {
      if (cancelled) return;
      if (u) setResolved(u); else setMissing(true);
    });
    getImageMeta(zettelHashFromUrl(src)).then((meta) => {
      if (!cancelled && meta?.width && meta?.height) {
        setAspect(`${meta.width} / ${meta.height}`);
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [src]);

  const mergedStyle: React.CSSProperties = {
    imageOrientation: "from-image",
    ...(aspect && !resolved ? { aspectRatio: aspect } : {}),
    ...style,
  };

  if (missing || loadError) {
    const name = typeof src === "string" && !isZettelImageUrl(src)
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
    // Keep the zettel:// reference in the markup: static export
    // rendering has no effects, and the exporter inlines images by
    // finding exactly this src. A placeholder without it exported
    // as an empty grey bar.
    // eslint-disable-next-line jsx-a11y/alt-text
    return (
      <img
        src={typeof src === "string" ? src : undefined}
        alt={alt}
        loading="lazy"
        className="min-h-24 w-full animate-pulse rounded-md bg-muted/40"
        style={mergedStyle}
        {...rest}
      />
    );
  }
  // eslint-disable-next-line jsx-a11y/alt-text
  return (
    // eslint-disable-next-line jsx-a11y/alt-text
    <img
      src={resolved}
      alt={alt}
      loading="lazy"
      style={mergedStyle}
      {...rest}
      onError={() => setLoadError(true)}
    />
  );
}
