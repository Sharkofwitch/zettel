import { useEffect, useState } from "react";
import { isZettelImageUrl, resolveToBlobUrl } from "@/lib/image-store";

// Renders an <img>. If src is a zettel://img/<hash> reference, it resolves
// to a blob URL from the IndexedDB image store.
export function ZettelImage(props: React.ImgHTMLAttributes<HTMLImageElement>) {
  const { src, alt, ...rest } = props;
  const [resolved, setResolved] = useState<string | undefined>(
    typeof src === "string" && !isZettelImageUrl(src) ? src : undefined,
  );
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (typeof src !== "string") return;
    if (!isZettelImageUrl(src)) { setResolved(src); setMissing(false); return; }
    setResolved(undefined);
    setMissing(false);
    resolveToBlobUrl(src).then((u) => {
      if (cancelled) return;
      if (u) setResolved(u); else setMissing(true);
    });
    return () => { cancelled = true; };
  }, [src]);

  if (missing) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-dashed border-border bg-muted/40 px-2 py-1 text-[11px] text-muted-foreground">
        image not found · {alt || "image"}
      </span>
    );
  }
  if (!resolved) {
    // Keep the zettel:// reference in the markup: static export
    // rendering has no effects, and the exporter inlines images by
    // finding exactly this src. A placeholder without it exported
    // as an empty grey bar.
    // eslint-disable-next-line jsx-a11y/alt-text
    return <img src={typeof src === "string" ? src : undefined} alt={alt} loading="lazy" className="min-h-24 w-full animate-pulse rounded-md bg-muted/40" {...rest} />;
  }
  // eslint-disable-next-line jsx-a11y/alt-text
  return <img src={resolved} alt={alt} loading="lazy" {...rest} />;
}
