// Content-addressed image store.
// Images are persisted as Blobs in IndexedDB keyed by their SHA-1 content hash
// and referenced from markdown as `zettel://img/<hash>`. This keeps the doc
// text tiny (no base64 bloat), enables real share links, and means the same
// image pasted twice de-duplicates automatically.

const DB_NAME = "zettel-images";
const STORE = "blobs";
const META = "meta";
const SCHEME = "zettel://img/";

export type ImageMeta = {
  hash: string;
  size: number;
  type: string;
  width?: number;
  height?: number;
};

let dbPromise: Promise<IDBDatabase> | null = null;
function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("no indexeddb"));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    // Version 2 adds a metadata store (dimensions, type, size) so
    // slide layout can reserve the right zone without loading the
    // image. The migration only creates the new store — blobs are
    // never moved or deleted, and metadata can always be re-derived
    // from the blob itself.
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx<T>(
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
  store: string = STORE,
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    const r = fn(s);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function sha1Hex(buf: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-1", buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// Branded so negating the guard keeps `string` instead of
// narrowing to `never` (a plain `u is string` predicate does
// exactly that once the value is already known to be a string).
export type ZettelImageUrl = string & { readonly __zettelImageUrl: unique symbol };

export function isZettelImageUrl(u: string | undefined | null): u is ZettelImageUrl {
  return !!u && u.startsWith(SCHEME);
}
export function zettelHashFromUrl(u: string): string {
  return u.slice(SCHEME.length).split(/[?#]/)[0];
}

const blobUrlCache = new Map<string, string>();
const metaCache = new Map<string, ImageMeta>();
const resolveInFlight = new Map<string, Promise<string | null>>();
const decodedSrcs = new Set<string>();

/** Synchronous cache reads. A remount (mode switch, slide change,
 *  preview re-render) must paint the image on the first frame —
 *  an async resolve, however fast, paints one placeholder frame
 *  first, and that frame is the flicker. */
export function peekBlobUrl(zettelUrl: string): string | undefined {
  if (!isZettelImageUrl(zettelUrl)) return undefined;
  return blobUrlCache.get(zettelHashFromUrl(zettelUrl));
}
export function peekImageMeta(hash: string): ImageMeta | undefined {
  return metaCache.get(hash);
}

/** Decode an image once, ahead of display (next slide, overview),
 *  so showing it never waits on the decoder. */
export function preloadImageSrc(src: string | undefined | null): void {
  if (!src || typeof Image === "undefined" || decodedSrcs.has(src)) return;
  decodedSrcs.add(src);
  const img = new Image();
  img.src = src;
  img.decode?.().catch(() => decodedSrcs.delete(src));
}
export function preloadZettelImage(zettelUrl: string): void {
  const cached = peekBlobUrl(zettelUrl);
  if (cached) {
    preloadImageSrc(cached);
    return;
  }
  void resolveToBlobUrl(zettelUrl).then((u) => preloadImageSrc(u));
}

/** Natural dimensions of an image blob, without keeping it around.
 *  Returns undefined for formats the browser cannot decode (the
 *  caller decides whether that is a rejection or a shrug). */
export async function probeImage(
  blob: Blob,
): Promise<{ width: number; height: number } | undefined> {
  try {
    if (typeof createImageBitmap === "function") {
      const bmp = await createImageBitmap(blob);
      const dims = { width: bmp.width, height: bmp.height };
      bmp.close();
      if (dims.width > 0 && dims.height > 0) return dims;
    }
  } catch {
    /* fall through to the <img> probe */
  }
  try {
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((res, rej) => {
        const el = new Image();
        el.onload = () => res(el);
        el.onerror = rej;
        el.src = url;
      });
      if (img.naturalWidth > 0) {
        return { width: img.naturalWidth, height: img.naturalHeight };
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export async function storeImage(
  file: Blob,
): Promise<{ url: string; hash: string; size: number; meta: ImageMeta }> {
  const buf = await file.arrayBuffer();
  const hash = await sha1Hex(buf);
  const existing = await tx<Blob | undefined>(
    "readonly",
    (s) => s.get(hash) as IDBRequest<Blob | undefined>,
  );
  if (!existing) {
    // A quota failure here must surface to the caller — silently
    // falling back to a data URL in the text would blow up autosave
    // and share links.
    await tx("readwrite", (s) => s.put(file, hash));
  }
  let meta = await getImageMeta(hash).catch(() => null);
  if (!meta) {
    const dims = await probeImage(file).catch(() => undefined);
    meta = {
      hash,
      size: file.size,
      type: file.type || "application/octet-stream",
      width: dims?.width,
      height: dims?.height,
    };
    await tx("readwrite", (s) => s.put(meta, hash), META).catch(() => undefined);
  }
  metaCache.set(hash, meta);
  // The blob URL exists before the markdown lands in the text, so
  // the first preview paint is the image itself, not a placeholder.
  if (!blobUrlCache.has(hash)) {
    const blob = existing ?? file;
    const u = URL.createObjectURL(blob);
    blobUrlCache.set(hash, u);
    preloadImageSrc(u);
  }
  return { url: `${SCHEME}${hash}`, hash, size: file.size, meta };
}

export async function getImageMeta(hash: string): Promise<ImageMeta | null> {
  try {
    const m = await tx<ImageMeta | undefined>(
      "readonly",
      (s) => s.get(hash) as IDBRequest<ImageMeta | undefined>,
      META,
    );
    if (m) {
      metaCache.set(hash, m);
      return m;
    }
    // Lazy backfill for images stored before metadata existed.
    const blob = await getImageBlob(hash);
    if (!blob) return null;
    const dims = await probeImage(blob).catch(() => undefined);
    const meta: ImageMeta = {
      hash,
      size: blob.size,
      type: blob.type || "application/octet-stream",
      width: dims?.width,
      height: dims?.height,
    };
    await tx("readwrite", (s) => s.put(meta, hash), META).catch(() => undefined);
    metaCache.set(hash, meta);
    return meta;
  } catch {
    return null;
  }
}

/** Downscale a huge photo to a maximum edge, keeping its format
 *  family (JPEG stays JPEG; transparency keeps PNG/WebP). The
 *  original blob is untouched — the caller stores the result as a
 *  new image and swaps the reference, one undo step. */
export async function resizeImageBlob(blob: Blob, maxEdge = 2560): Promise<Blob | null> {
  const dims = await probeImage(blob);
  if (!dims || Math.max(dims.width, dims.height) <= maxEdge) return null;
  const scale = maxEdge / Math.max(dims.width, dims.height);
  const w = Math.max(1, Math.round(dims.width * scale));
  const h = Math.max(1, Math.round(dims.height * scale));
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const el = new Image();
      el.onload = () => res(el);
      el.onerror = rej;
      el.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    const mime = ["image/jpeg", "image/png", "image/webp"].includes(blob.type)
      ? blob.type
      : "image/png";
    return await new Promise<Blob | null>((res) => canvas.toBlob((b) => res(b), mime, 0.88));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function deleteImage(hash: string): Promise<void> {
  await tx("readwrite", (s) => s.delete(hash));
  await tx("readwrite", (s) => s.delete(hash), META).catch(() => undefined);
  const u = blobUrlCache.get(hash);
  if (u) {
    URL.revokeObjectURL(u);
    decodedSrcs.delete(u);
  }
  blobUrlCache.delete(hash);
  metaCache.delete(hash);
}

export async function getImageBlob(hash: string): Promise<Blob | null> {
  try {
    const b = await tx<Blob | undefined>(
      "readonly",
      (s) => s.get(hash) as IDBRequest<Blob | undefined>,
    );
    return b ?? null;
  } catch {
    return null;
  }
}

export function resolveToBlobUrl(zettelUrl: string): Promise<string | null> {
  if (!isZettelImageUrl(zettelUrl)) return Promise.resolve(null);
  const hash = zettelHashFromUrl(zettelUrl);
  const cached = blobUrlCache.get(hash);
  if (cached) return Promise.resolve(cached);
  // One in-flight resolve per hash: parallel mounts (stage +
  // overview + next-slide thumb) share it instead of racing to
  // create competing blob URLs for the same image.
  let pending = resolveInFlight.get(hash);
  if (!pending) {
    pending = getImageBlob(hash).then((blob) => {
      resolveInFlight.delete(hash);
      if (!blob) return null;
      const existing = blobUrlCache.get(hash);
      if (existing) return existing;
      const u = URL.createObjectURL(blob);
      blobUrlCache.set(hash, u);
      return u;
    });
    resolveInFlight.set(hash, pending);
  }
  return pending;
}

export async function resolveToDataUrl(zettelUrl: string): Promise<string | null> {
  if (!isZettelImageUrl(zettelUrl)) return null;
  const hash = zettelHashFromUrl(zettelUrl);
  const blob = await getImageBlob(hash);
  if (!blob) return null;
  return await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result ?? ""));
    r.onerror = rej;
    r.readAsDataURL(blob);
  });
}

// Resolve every zettel:// image reference in an HTML string to inlined data URLs
// (used by the PDF / HTML exporters so the artifact is fully self-contained).
export async function inlineZettelImagesInHtml(html: string): Promise<string> {
  const re = new RegExp(`${SCHEME.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\$&")}([a-f0-9]{40})`, "g");
  const seen = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) seen.add(m[1]);
  const map = new Map<string, string>();
  await Promise.all(
    Array.from(seen).map(async (hash) => {
      const data = await resolveToDataUrl(`${SCHEME}${hash}`);
      if (data) map.set(hash, data);
    }),
  );
  return html.replace(re, (_full, hash: string) => map.get(hash) ?? _full);
}

export async function storeDataUrl(dataUrl: string): Promise<string> {
  const blob = await (await fetch(dataUrl)).blob();
  const stored = await storeImage(blob);
  return stored.url;
}

/** Every zettel:// hash referenced by a text. */
export function imageHashesIn(text: string): string[] {
  return [...new Set([...text.matchAll(/zettel:\/\/img\/([a-f0-9]{40})/g)].map((m) => m[1]))];
}

export async function listImages(): Promise<ImageMeta[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, "readonly");
    const s = t.objectStore(STORE);
    const out: ImageMeta[] = [];
    const cur = s.openCursor();
    cur.onsuccess = () => {
      const c = cur.result;
      if (!c) {
        resolve(out);
        return;
      }
      const v = c.value as Blob;
      out.push({ hash: String(c.key), size: v.size, type: v.type || "" });
      c.continue();
    };
    cur.onerror = () => reject(cur.error);
  });
}
