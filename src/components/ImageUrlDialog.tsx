import { useEffect, useState } from "react";

// Image from a URL: embed it or link it — the writer chooses, with
// the trade-offs stated in the dialog, not buried in help text.
// Embedding downloads the file onto this device; linking keeps the
// URL in the text, so the foreign server sees every open and the
// picture can change or vanish.

export function ImageUrlDialog({
  initialUrl = "",
  onCancel,
  onEmbed,
  onLink,
}: {
  initialUrl?: string;
  onCancel: () => void;
  /** Download and store locally. Resolves false with a reason when
   *  the download is blocked, so the dialog can offer linking. */
  onEmbed: (url: string) => Promise<{ ok: boolean; reason?: string }>;
  onLink: (url: string) => void;
}) {
  const [url, setUrl] = useState(initialUrl);
  const [mode, setMode] = useState<"embed" | "link">("embed");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = url.trim();
  const valid = /^https?:\/\/\S+$/i.test(trimmed) || /^data:image\//i.test(trimmed);
  // A disabled button alone explains nothing. Name the problem
  // inline as soon as the field holds something unusable.
  const invalidMessage =
    !trimmed || valid
      ? null
      : /^data:/i.test(trimmed)
        ? "That data URL is not an image. Paste an https:// image URL, or a data:image/… URL."
        : /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
          ? "Only http://, https:// or data:image/ URLs can be inserted — other link schemes are not allowed here."
          : "That does not look like a complete image URL. Paste one starting with https:// (or http://), for example https://…/picture.jpg.";

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onCancel]);

  const submit = async () => {
    if (!valid || busy) return;
    const target = url.trim();
    if (mode === "link") {
      onLink(target);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await onEmbed(target);
    setBusy(false);
    if (!result.ok) {
      setError(
        result.reason ??
          "That image could not be downloaded (the server may block it). You can link it instead.",
      );
      setMode("link");
    }
  };

  const option = (value: "embed" | "link", title: string, desc: string) => (
    <button
      type="button"
      onClick={() => setMode(value)}
      aria-pressed={mode === value}
      className={`w-full rounded-2xl border px-3.5 py-3 text-left zet-trans ${
        mode === value
          ? "border-primary/60 bg-primary/5"
          : "border-border hover:bg-muted/50"
      }`}
    >
      <span className="flex items-center gap-2 text-[13px] font-medium">
        <span
          className={`h-2 w-2 rounded-full ${mode === value ? "bg-primary" : "bg-muted-foreground/40"}`}
          aria-hidden="true"
        />
        {title}
      </span>
      <span className="mt-1 block text-[12px] leading-5 text-muted-foreground">{desc}</span>
    </button>
  );

  return (
    <section
      className="scrim fixed inset-0 z-[75] flex items-start justify-center px-3 pt-[12dvh]"
      onMouseDown={onCancel}
    >
      <div
        className="sheet zet-rise w-full max-w-lg rounded-3xl p-5 shadow-pop"
        role="dialog"
        aria-label="Image from URL"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="font-serif text-[16px] font-semibold">Image from URL</div>
        <input
          autoFocus
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") void submit();
          }}
          placeholder="https://…/picture.jpg"
          aria-label="Image URL"
          aria-invalid={invalidMessage !== null}
          aria-describedby={invalidMessage ? "image-url-error" : undefined}
          inputMode="url"
          className="mt-3 w-full rounded-xl bg-muted/60 px-3 py-2 font-mono text-[13px] outline-none placeholder:text-muted-foreground/60"
        />
        {invalidMessage && (
          <p
            id="image-url-error"
            role="alert"
            className="mt-2 rounded-xl bg-destructive/10 px-3 py-2 text-[12px] leading-5 text-destructive"
          >
            {invalidMessage}
          </p>
        )}
        {valid && !url.trim().startsWith("data:") && (
          <div className="mt-3 overflow-hidden rounded-2xl bg-muted/40">
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            <img
              src={url.trim()}
              alt=""
              className="max-h-44 w-full object-contain"
              onError={() =>
                setError(
                  `${url.trim().split(/[?#]/)[0].split("/").pop() || "That URL"} did not load as an image — ${url.trim()}`,
                )
              }
              onLoad={() => setError(null)}
            />
          </div>
        )}
        <div className="mt-3 grid gap-2">
          {option(
            "embed",
            "Download and embed (recommended)",
            "Stored on this device like a pasted image. Works offline and travels in every export.",
          )}
          {option(
            "link",
            "Link only",
            "The URL stays in the text. The note stays small, but the image needs the network, its server sees every open, and it can change or disappear. Exports fetch it when they can.",
          )}
        </div>
        {error && (
          <p className="mt-3 rounded-xl bg-destructive/10 px-3 py-2 text-[12px] leading-5 text-destructive">
            {error}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full bg-muted px-4 py-1.5 text-[12px] font-medium zet-trans hover:bg-accent"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!valid || busy}
            onClick={() => void submit()}
            className="rounded-full bg-foreground px-4 py-1.5 text-[12px] font-medium text-background zet-trans hover:opacity-90 disabled:opacity-40"
          >
            {busy ? "Downloading…" : mode === "embed" ? "Embed image" : "Link image"}
          </button>
        </div>
      </div>
    </section>
  );
}
