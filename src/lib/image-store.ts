// Content-addressed image store.
// Images are persisted as Blobs in IndexedDB keyed by their SHA-1 content hash
// and referenced from markdown as `zettel://img/<hash>`. This keeps the doc
// text tiny (no base64 bloat), enables real share links, and means the same
// image pasted twice de-duplicates automatically.

const DB_NAME = "zettel-images";
const STORE = "blobs";
const SCHEME = "zettel://img/";

let dbPromise: Promise<IDBDatabase> | null = null;
function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("no indexeddb"));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const s = t.objectStore(STORE);
    const r = fn(s);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function sha1Hex(buf: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-1", buf);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function isZettelImageUrl(u: string | undefined | null): u is string {
  return !!u && u.startsWith(SCHEME);
}
export function zettelHashFromUrl(u: string): string {
  return u.slice(SCHEME.length).split(/[?#]/)[0];
}

const blobUrlCache = new Map<string, string>();

export async function storeImage(file: Blob): Promise<{ url: string; hash: string; size: number }> {
  const buf = await file.arrayBuffer();
  const hash = await sha1Hex(buf);
  const existing = await tx<Blob | undefined>("readonly", (s) => s.get(hash) as IDBRequest<Blob | undefined>);
  if (!existing) {
    await tx("readwrite", (s) => s.put(file, hash));
  }
  return { url: `${SCHEME}${hash}`, hash, size: file.size };
}

export async function getImageBlob(hash: string): Promise<Blob | null> {
  try {
    const b = await tx<Blob | undefined>("readonly", (s) => s.get(hash) as IDBRequest<Blob | undefined>);
    return b ?? null;
  } catch {
    return null;
  }
}

export async function resolveToBlobUrl(zettelUrl: string): Promise<string | null> {
  if (!isZettelImageUrl(zettelUrl)) return null;
  const hash = zettelHashFromUrl(zettelUrl);
  const cached = blobUrlCache.get(hash);
  if (cached) return cached;
  const blob = await getImageBlob(hash);
  if (!blob) return null;
  const u = URL.createObjectURL(blob);
  blobUrlCache.set(hash, u);
  return u;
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

export async function listImages(): Promise<{ hash: string; size: number }[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, "readonly");
    const s = t.objectStore(STORE);
    const out: { hash: string; size: number }[] = [];
    const cur = s.openCursor();
    cur.onsuccess = () => {
      const c = cur.result;
      if (!c) { resolve(out); return; }
      const v = c.value as Blob;
      out.push({ hash: String(c.key), size: v.size });
      c.continue();
    };
    cur.onerror = () => reject(cur.error);
  });
}
