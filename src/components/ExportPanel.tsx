import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

type Format =
  | "md"
  | "html"
  | "pdf"
  | "pptx"
  | "bundle"
  | "txt"
  | "copy-md"
  | "copy-rich"
  | "link"
  | "slides-html"
  | "slides-pdf";

type Props = {
  onClose: () => void;
  /** A dialog stacked above this panel (share link) owns Escape;
   *  this panel must not also close underneath it. */
  escapeBlocked?: boolean;
  filename: string;
  wordCount: number;
  minutes: number;
  charCount: number;
  previewHtml: () => Promise<string>; // already inlined images
  downloadMd: (opts: { otherTools?: boolean; stripNotes?: boolean }) => void;
  downloadSlidesHtml?: () => void;
  printSlides?: (includeNotes: boolean) => void;
  imageReport?: {
    embedded: number;
    linked: number;
    missing: string[];
    hasNotes: boolean;
  } | null;
  downloadHtml: (opts: { selfContained: boolean; theme: "light" | "dark" }) => Promise<void> | void;
  downloadPdf: (opts: { cover: boolean }) => Promise<void> | void;
  downloadPptx: () => Promise<void> | void;
  downloadBundle: () => void;
  downloadTxt: () => void;
  copyMarkdown: () => Promise<void> | void;
  copyRich: () => Promise<void> | void;
  shareLink: () => Promise<string | null | void>;
};

const FORMATS: { id: Format; title: string; desc: string; tag: string }[] = [
  {
    id: "pdf",
    title: "Print / PDF",
    desc: "Opens the print dialog with a typeset A4 layout — choose “Save as PDF” there. Images and diagrams are embedded.",
    tag: "Print-ready",
  },
  {
    id: "pptx",
    title: "PowerPoint",
    desc: "Editable .pptx in the slide theme — layout follows your words; speaker notes land in the notes field, tables, charts and images come along. Code travels without syntax colours; diagrams and display math become named placeholders.",
    tag: "Slides",
  },
  {
    id: "slides-html",
    title: "Slides as HTML",
    desc: "One page per slide in the same layout and theme as Present. Speaker notes stay out.",
    tag: "Slides",
  },
  {
    id: "slides-pdf",
    title: "Slides as PDF",
    desc: "Print dialog, landscape — save as PDF there. Optionally with a speaker-notes page after each slide, the same notes as the .pptx.",
    tag: "Slides",
  },
  {
    id: "html",
    title: "HTML",
    desc: "One web page with images and diagrams embedded. Math styling loads from a CDN.",
    tag: "Web",
  },
  {
    id: "md",
    title: "Markdown",
    desc: "Plain .md for git and other tools. Embedded images travel as data URLs; speaker notes travel too unless you strip them.",
    tag: "Portable",
  },
  {
    id: "bundle",
    title: "Zettel bundle",
    desc: ".zet.json — all notes, images, settings and history in one file, speaker notes included.",
    tag: "Workspace",
  },
  { id: "txt", title: "Plain text", desc: "Just the words, no syntax.", tag: "Minimal" },
  {
    id: "copy-md",
    title: "Copy markdown",
    desc: "Raw text to your clipboard. Embedded images are references that only work here — you will be offered an embedded copy.",
    tag: "Clipboard",
  },
  {
    id: "copy-rich",
    title: "Copy as rich text",
    desc: "Paste into email or a document with formatting.",
    tag: "Clipboard",
  },
  {
    id: "link",
    title: "Share link",
    desc: "Shows the URL that carries this note’s full source text, speaker notes included (images stay behind), ready to copy. Opening it never overwrites the reader’s notes.",
    tag: "Link",
  },
];

export function ExportPanel(p: Props) {
  const [pdfCover, setPdfCover] = useState(true);
  const [htmlSelfContained, setHtmlSelfContained] = useState(true);
  const [htmlTheme, setHtmlTheme] = useState<"light" | "dark">("light");
  const [busy, setBusy] = useState<Format | null>(null);
  const [mdOtherTools, setMdOtherTools] = useState(false);
  const [mdStripNotes, setMdStripNotes] = useState(false);
  const [slidesNotes, setSlidesNotes] = useState(true);
  const [preview, setPreview] = useState<string>("");
  const [linkError, setLinkError] = useState<string | null>(null);

  // Render once on open. Depending on the whole props object
  // re-rendered the preview on every parent render, so the plate
  // could change under the reader while scrolling.
  const previewHtmlRef = useRef(p.previewHtml);
  useEffect(() => {
    let cancelled = false;
    previewHtmlRef
      .current()
      .then((html) => {
        if (!cancelled) setPreview(html);
      })
      .catch(() => {
        if (!cancelled) setPreview("");
      });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !p.escapeBlocked) p.onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [p]);

  const stats = useMemo(
    () => ({
      words: p.wordCount.toLocaleString(),
      minutes: `${p.minutes} min`,
      chars: `${(p.charCount / 1000).toFixed(1)}k`,
    }),
    [p.wordCount, p.minutes, p.charCount],
  );

  const run = async (id: Format) => {
    setBusy(id);
    try {
      if (id === "pdf") {
        await p.downloadPdf({ cover: pdfCover });
        p.onClose();
      } else if (id === "pptx") await p.downloadPptx();
      else if (id === "html")
        await p.downloadHtml({ selfContained: htmlSelfContained, theme: htmlTheme });
      else if (id === "md") p.downloadMd({ otherTools: mdOtherTools, stripNotes: mdStripNotes });
      else if (id === "slides-html") p.downloadSlidesHtml?.();
      else if (id === "slides-pdf") {
        p.printSlides?.(slidesNotes);
        p.onClose();
      } else if (id === "bundle") p.downloadBundle();
      else if (id === "txt") p.downloadTxt();
      else if (id === "copy-md") await p.copyMarkdown();
      else if (id === "copy-rich") await p.copyRich();
      else if (id === "link") {
        setLinkError(null);
        const url = await p.shareLink();
        // Stack, not replace: the share dialog opens above this
        // panel (higher z-index), and Escape or Done returns here
        // with every export choice intact. Too-large notes get the
        // reason here instead of a hidden toast.
        if (!url)
          setLinkError(
            "This note is too large for a share link — export a bundle or HTML instead.",
          );
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="fixed inset-0 z-[70] flex flex-col bg-background">
      <header className="border-b border-border/60">
        <div className="grid items-center md:grid-cols-[1fr_440px]">
          <div className="px-4 py-3 sm:px-8">
            <div className="mx-auto w-full max-w-3xl">
              <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                Export
              </div>
              <div className="truncate text-base font-semibold tracking-tight">{p.filename}</div>
            </div>
          </div>
          <div className="flex justify-end px-4 pb-3 sm:px-6 md:py-3">
            <button
              onClick={p.onClose}
              className="rounded-lg bg-foreground px-3 py-1.5 text-xs font-medium text-background hover:opacity-90"
            >
              Done
            </button>
          </div>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 overflow-hidden md:grid-cols-[1fr_440px]">
        {/* left — choices */}
        <div className="scroll-clean min-h-0 overflow-y-auto px-4 py-6 sm:px-8">
          <div className="mx-auto max-w-3xl">
            <div className="mb-6 flex flex-wrap gap-2 text-[11px]">
              <Chip>{stats.words} words</Chip>
              <Chip>{stats.chars} characters</Chip>
              <Chip>~{stats.minutes} read</Chip>
            </div>

            {p.imageReport &&
              (p.imageReport.embedded > 0 ||
                p.imageReport.linked > 0 ||
                p.imageReport.missing.length > 0 ||
                p.imageReport.hasNotes) && (
                <div className="mb-6 rounded-2xl bg-muted/50 px-4 py-3 text-[12px] leading-5 text-muted-foreground">
                  {p.imageReport.embedded > 0 &&
                    `${p.imageReport.embedded} embedded image${p.imageReport.embedded === 1 ? "" : "s"} travel in file exports, not in share links or rooms. `}
                  {p.imageReport.linked > 0 &&
                    `${p.imageReport.linked} linked image${p.imageReport.linked === 1 ? "" : "s"} load${p.imageReport.linked === 1 ? "s" : ""} from ${p.imageReport.linked === 1 ? "its" : "their"} server; exports fetch ${p.imageReport.linked === 1 ? "it" : "them"} when allowed. `}
                  {p.imageReport.missing.length > 0 &&
                    `Missing on this device (placeholder in exports): ${p.imageReport.missing.join(", ")}. `}
                  {p.imageReport.hasNotes &&
                    "Speaker notes travel in markdown, bundle, share links and the .pptx notes field — never on a slide."}
                </div>
              )}

            <h2 className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              Document
            </h2>
            <div className="sheet overflow-hidden rounded-3xl">
              {FORMATS.slice(0, 8).map((f, i) => (
                <Row key={f.id} f={f} first={i === 0} onRun={() => run(f.id)} busy={busy === f.id}>
                  {f.id === "pdf" ? (
                    <Option label="Cover page" value={pdfCover} onChange={setPdfCover} />
                  ) : f.id === "md" ? (
                    <>
                      <Option
                        label="For other tools (no size attributes)"
                        value={mdOtherTools}
                        onChange={setMdOtherTools}
                      />
                      <Option
                        label="Remove speaker notes"
                        value={mdStripNotes}
                        onChange={setMdStripNotes}
                      />
                    </>
                  ) : f.id === "slides-pdf" ? (
                    <Option
                      label="Speaker-notes pages"
                      value={slidesNotes}
                      onChange={setSlidesNotes}
                    />
                  ) : f.id === "html" ? (
                    <>
                      <Option
                        label="Embed images"
                        value={htmlSelfContained}
                        onChange={setHtmlSelfContained}
                      />
                      <div className="inline-flex items-center gap-2.5 text-[11px]">
                        <span className="text-muted-foreground">Theme</span>
                        <div className="flex gap-1">
                          {(["light", "dark"] as const).map((t) => (
                            <button
                              key={t}
                              onClick={() => setHtmlTheme(t)}
                              className={`rounded-full border px-2.5 py-0.5 capitalize ${htmlTheme === t ? "border-primary/60 bg-primary/5" : "border-border"}`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : undefined}
                </Row>
              ))}
            </div>

            <h2 className="mb-2 mt-7 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              Clipboard & link
            </h2>
            {linkError && (
              <div className="mb-3 rounded-2xl bg-destructive/10 px-4 py-3 text-[12px] leading-5 text-destructive">
                {linkError}
              </div>
            )}
            <div className="sheet overflow-hidden rounded-3xl">
              {FORMATS.slice(8).map((f, i) => (
                <Row
                  key={f.id}
                  f={f}
                  first={i === 0}
                  onRun={() => run(f.id)}
                  busy={busy === f.id}
                />
              ))}
            </div>
          </div>
        </div>

        {/* right — preview */}
        <aside className="hidden min-h-0 border-l border-border/60 bg-muted/20 p-4 md:flex md:flex-col">
          <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Preview
          </div>
          <div className="scroll-clean min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-background p-5 shadow-soft">
            {preview ? (
              <div
                className="prose-zet min-w-0 text-[14px] [&_pre]:whitespace-pre-wrap [&_pre_code]:whitespace-pre-wrap [&_pre_code]:break-words"
                dangerouslySetInnerHTML={{ __html: preview }}
              />
            ) : (
              <div className="text-xs text-muted-foreground">Rendering preview…</div>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}

const ACTION: Record<Format, string> = {
  pdf: "Print…",
  pptx: "Download .pptx",
  html: "Download HTML",
  md: "Download .md",
  bundle: "Download bundle",
  txt: "Download .txt",
  "copy-md": "Copy",
  "copy-rich": "Copy",
  link: "Show link",
  "slides-html": "Download HTML",
  "slides-pdf": "Print…",
};

function Row({
  f,
  first,
  onRun,
  busy,
  children,
}: {
  f: { id: Format; title: string; desc: string; tag: string };
  first: boolean;
  onRun: () => void;
  busy: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={`px-4 py-3.5 sm:px-5 ${first ? "" : "border-t border-border/70"}`}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold tracking-tight">{f.title}</div>
          <div className="mt-0.5 text-[12px] leading-5 text-muted-foreground">{f.desc}</div>
        </div>
        <button
          onClick={onRun}
          disabled={busy}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-medium zet-trans disabled:opacity-50 ${f.id === "pdf" ? "bg-foreground text-background hover:opacity-90" : "bg-muted text-foreground/85 hover:bg-accent"}`}
        >
          {busy ? "Working…" : ACTION[f.id]}
        </button>
      </div>
      {children && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-7 gap-y-2">{children}</div>
      )}
    </div>
  );
}

function Option({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2.5 text-[12px]">
      <span className="text-foreground/80">{label}</span>
      <button
        onClick={() => onChange(!value)}
        className={`relative h-5 w-9 shrink-0 rounded-full border zet-trans ${value ? "border-transparent bg-foreground" : "border-border bg-[color-mix(in_oklab,var(--foreground)_22%,transparent)]"}`}
        type="button"
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-background shadow zet-trans ${value ? "left-[18px]" : "left-0.5"}`}
        />
      </button>
    </label>
  );
}

function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-full bg-muted/60 px-2.5 py-1 text-muted-foreground">{children}</span>
  );
}
