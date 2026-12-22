import { useEffect, useState } from "react";
import type { ImageAlign } from "@/lib/image-syntax";

// The one contextual tool for an image, wherever it is selected:
// size, alignment, alt text, caption, edit, replace, remove.
// Alt and caption are separate fields on purpose — the caption is
// visible, the alt is what a screen reader says; copying one into
// the other would read the same words twice.

export type ImageToolbarValue = {
  alt: string;
  caption?: string;
  width?: string;
  align?: ImageAlign;
  /** Natural proportion "1600x900" — carried through every
   *  toolbar rewrite untouched, never dropped by a size,
   *  alignment, alt or caption change. */
  ratio?: string;
};

const SIZES: { label: string; width?: string; hint: string }[] = [
  { label: "S", width: "small", hint: "Small — a third of the column" },
  { label: "M", width: "medium", hint: "Medium — two thirds" },
  { label: "L", width: "large", hint: "Large — full column" },
  { label: "Full", width: "full", hint: "Full — edge to edge" },
];

export function ImageToolbar({
  value,
  onChange,
  onEdit,
  onReplace,
  onRemove,
  onClose,
}: {
  value: ImageToolbarValue;
  onChange: (next: ImageToolbarValue) => void;
  onEdit?: () => void;
  onReplace?: () => void;
  onRemove?: () => void;
  onClose?: () => void;
}) {
  const [field, setField] = useState<null | "alt" | "caption">(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    setField(null);
  }, [value.alt, value.caption]);

  const openField = (which: "alt" | "caption") => {
    setDraft(which === "alt" ? value.alt : (value.caption ?? ""));
    setField(which);
  };
  const commitField = () => {
    if (!field) return;
    onChange(
      field === "alt"
        ? { ...value, alt: draft.trim() }
        : { ...value, caption: draft.trim() || undefined },
    );
    setField(null);
  };

  const btn =
    "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[12px] zet-trans hover:bg-muted";
  const active = "bg-muted font-medium text-foreground";

  return (
    <div
      className="sheet zet-pop flex max-w-[94vw] flex-wrap items-center gap-0.5 rounded-full border border-border px-1.5 py-1 shadow-pop"
      role="toolbar"
      aria-label="Image"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <span className="px-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
        Image
      </span>
      {SIZES.map((s) => (
        <button
          key={s.label}
          type="button"
          title={s.hint}
          className={`${btn} ${value.width === s.width ? active : "text-foreground/80"}`}
          onClick={() => onChange({ ...value, width: s.width })}
        >
          {s.label}
        </button>
      ))}
      <span className="mx-0.5 h-4 w-px bg-border" aria-hidden="true" />
      {(
        [
          ["left", "⇤", "Align left"],
          ["center", "↔", "Align centre"],
          ["right", "⇥", "Align right"],
        ] as [ImageAlign, string, string][]
      ).map(([align, glyph, hint]) => (
        <button
          key={align}
          type="button"
          title={hint}
          aria-label={hint}
          className={`${btn} ${(value.align ?? "center") === align ? active : "text-foreground/80"}`}
          onClick={() => onChange({ ...value, align })}
        >
          {glyph}
        </button>
      ))}
      <span className="mx-0.5 h-4 w-px bg-border" aria-hidden="true" />
      <button
        type="button"
        className={`${btn} text-foreground/80`}
        title={
          value.alt
            ? `Alt text: ${value.alt}`
            : "No alt text yet — describe the image for screen readers, or leave empty if it is purely decorative"
        }
        onClick={() => openField("alt")}
      >
        Alt
        {!value.alt && <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />}
      </button>
      <button
        type="button"
        className={`${btn} text-foreground/80`}
        title={
          value.caption ? `Caption: ${value.caption}` : "Add a visible caption under the image"
        }
        onClick={() => openField("caption")}
      >
        Caption
      </button>
      {onEdit && (
        <button type="button" className={`${btn} text-foreground/80`} onClick={onEdit}>
          Edit
        </button>
      )}
      {onReplace && (
        <button type="button" className={`${btn} text-foreground/80`} onClick={onReplace}>
          Replace
        </button>
      )}
      {onRemove && (
        <button
          type="button"
          className={`${btn} text-foreground/80 hover:text-destructive`}
          onClick={onRemove}
        >
          Remove
        </button>
      )}
      {onClose && (
        <button
          type="button"
          aria-label="Close image toolbar"
          className={`${btn} text-muted-foreground`}
          onClick={onClose}
        >
          ✕
        </button>
      )}
      {field && (
        <span className="flex w-full items-center gap-1.5 px-1 pb-1 pt-1.5">
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitField();
              if (e.key === "Escape") setField(null);
              e.stopPropagation();
            }}
            placeholder={
              field === "alt"
                ? "Description for screen readers (empty = decorative)"
                : "Caption under the image"
            }
            aria-label={field === "alt" ? "Alt text" : "Caption"}
            className="min-w-0 flex-1 rounded-full bg-muted/60 px-3 py-1.5 text-[13px] outline-none placeholder:text-muted-foreground/70"
          />
          <button
            type="button"
            className="shrink-0 rounded-full bg-foreground px-3 py-1.5 text-[12px] font-medium text-background"
            onClick={commitField}
          >
            Done
          </button>
        </span>
      )}
    </div>
  );
}
