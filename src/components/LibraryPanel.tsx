import { useEffect, useMemo, useState } from "react";
import {
  backlinksOf,
  noteSnippet,
  noteTitle,
  outlineOf,
  searchNotes,
  tagsOf,
  type Note,
} from "@/lib/notes";

// The library: every note, search across all of them, tags, outline
// and backlinks — one quiet rail. On narrow screens the same panel
// becomes a sheet (the parent positions it).

export function LibraryPanel({
  notes,
  activeId,
  onOpen,
  onNew,
  onDelete,
  onJumpHeading,
  activeHeadingLine,
  initialTag,
  onSearchEscape,
}: {
  notes: Note[];
  activeId: string;
  onOpen: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onJumpHeading: (at: number, line: number) => void;
  activeHeadingLine?: number;
  initialTag?: string | null;
  /** Escape in the search field: query cleared here, the parent
      hands focus back to the editor. The rail itself stays. */
  onSearchEscape?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(initialTag ?? null);
  // Tag arrives as a prop, not a remount key: switching tags must
  // not lose the search query, scroll position or focus.
  useEffect(() => {
    setTag(initialTag ?? null);
  }, [initialTag]);
  const [tab, setTab] = useState<"notes" | "outline">("notes");
  // Inline two-step delete confirm. window.confirm was the old
  // gate and silently did nothing where native dialogs are
  // suppressed — the ✕ looked dead. This always works.
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const active = notes.find((n) => n.id === activeId);
  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of notes) for (const t of tagsOf(n.text)) counts.set(t, (counts.get(t) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [notes]);

  const visible = useMemo(() => {
    let list = [...notes].sort((a, b) => b.updatedAt - a.updatedAt);
    if (tag) list = list.filter((n) => tagsOf(n.text).includes(tag));
    if (query.trim().length >= 2) {
      const hitIds = new Set(searchNotes(notes, query).map((h) => h.note.id));
      list = list.filter((n) => hitIds.has(n.id));
    } else if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter((n) => noteTitle(n).toLowerCase().includes(q));
    }
    return list;
  }, [notes, query, tag]);

  // A tag filter must never hide the note you just opened (e.g. by
  // following a wiki link): if the active note is outside the
  // filter, the filter steps aside.
  useEffect(() => {
    if (tag && active && !tagsOf(active.text).includes(tag)) setTag(null);
  }, [tag, active]);

  const headings = useMemo(() => (active ? outlineOf(active.text) : []), [active]);
  const backlinks = useMemo(() => (active ? backlinksOf(notes, active) : []), [notes, active]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-1 px-3 pb-2 pt-3">
        <div className="flex rounded-full bg-muted/60 p-0.5 text-[12px]">
          {(["notes", "outline"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-full px-3 py-1 capitalize zet-trans ${
                tab === t
                  ? "bg-background text-foreground shadow-soft"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <button
          onClick={onNew}
          title="New note (⌥⌘N)"
          className="ml-auto rounded-full bg-foreground px-3 py-1 text-[12px] font-medium text-background zet-trans hover:opacity-90"
        >
          + Note
        </button>
      </div>

      {tab === "notes" ? (
        <>
          <div className="px-3 pb-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Escape") return;
                // Defined behaviour: Escape clears the query and
                // leaves the search field for the editor — it
                // never leaves a stale filter with focus trapped
                // in the rail.
                e.preventDefault();
                e.stopPropagation();
                setQuery("");
                e.currentTarget.blur();
                onSearchEscape?.();
              }}
              placeholder="Search all notes…"
              aria-label="Search all notes"
              className="w-full rounded-xl bg-muted/50 px-3 py-2 text-[13px] outline-none placeholder:text-muted-foreground/60 focus:bg-muted"
            />
            {tag && (
              <button
                onClick={() => setTag(null)}
                className="mt-2 rounded-full bg-foreground px-2.5 py-0.5 text-[11px] text-background zet-trans hover:opacity-90"
                title="Clear tag filter"
              >
                #{tag} ✕
              </button>
            )}
            {allTags.some(([t]) => t !== tag) && (
              <div className="mt-2 flex flex-wrap gap-1">
                {/* The active tag already shows as the clear-filter
                    chip above; listing it again here duplicated
                    the row. */}
                {allTags
                  .filter(([t]) => t !== tag)
                  .slice(0, 14)
                  .map(([t, count]) => (
                    <button
                      key={t}
                      onClick={() => setTag(tag === t ? null : t)}
                      className={`rounded-full px-2 py-0.5 text-[11px] zet-trans ${
                        tag === t
                          ? "bg-foreground text-background"
                          : "bg-muted/60 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      #{t} {count > 1 ? count : ""}
                    </button>
                  ))}
              </div>
            )}
          </div>
          <div className="scroll-clean min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3">
            {visible.length === 0 && (
              <p className="px-2 py-6 text-[13px] leading-5 text-muted-foreground">
                {query || tag ? "No notes match." : "No notes yet — write the first one."}
              </p>
            )}
            {visible.map((n) => (
              <div
                key={n.id}
                className={`group relative mb-0.5 rounded-2xl px-3 py-2.5 zet-trans ${
                  n.id === activeId ? "bg-muted shadow-soft" : "hover:bg-muted/50"
                }`}
              >
                <button onClick={() => onOpen(n.id)} className="block w-full text-left">
                  <span className="block truncate font-serif text-[15px] font-semibold leading-snug">
                    {noteTitle(n)}
                  </span>
                  <span className="mt-0.5 line-clamp-2 block text-[12px] leading-4 text-muted-foreground">
                    {noteSnippet(n.text) || "Empty note"}
                  </span>
                  <span className="mt-1 block text-[11px] tabular-nums text-muted-foreground/80">
                    {new Date(n.updatedAt).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })}
                    {tagsOf(n.text).length > 0 &&
                      ` · ${tagsOf(n.text)
                        .map((t) => `#${t}`)
                        .join(" ")}`}
                  </span>
                </button>
                {notes.length > 1 && confirmDeleteId !== n.id && (
                  <button
                    onClick={() => setConfirmDeleteId(n.id)}
                    aria-label={`Delete ${noteTitle(n)}`}
                    title={`Delete ${noteTitle(n)}`}
                    className="absolute right-2 top-2 rounded-full px-1.5 text-[11px] text-muted-foreground opacity-0 zet-trans hover:text-destructive focus-visible:opacity-100 group-hover:opacity-60"
                  >
                    ✕
                  </button>
                )}
                {confirmDeleteId === n.id && (
                  <span className="mt-2 flex items-center gap-1">
                    <button
                      onClick={() => {
                        setConfirmDeleteId(null);
                        onDelete(n.id);
                      }}
                      aria-label={`Confirm delete ${noteTitle(n)}`}
                      className="rounded-full bg-destructive px-2 py-0.5 text-[11px] font-medium text-white zet-trans hover:opacity-90"
                    >
                      Delete?
                    </button>
                    <button
                      onClick={() => setConfirmDeleteId(null)}
                      aria-label="Cancel delete"
                      className="rounded-full bg-muted px-2 py-0.5 text-[11px] zet-trans hover:bg-accent"
                    >
                      Keep
                    </button>
                  </span>
                )}
              </div>
            ))}
            {backlinks.length > 0 && (
              <div className="mt-4 border-t border-border/60 px-2 pt-3">
                <div className="pb-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  Linked from
                </div>
                {backlinks.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => onOpen(n.id)}
                    className="block w-full truncate rounded-lg px-2 py-1 text-left text-[13px] text-foreground/85 zet-trans hover:bg-muted/60"
                  >
                    ← {noteTitle(n)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="scroll-clean min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3">
          {headings.length === 0 ? (
            <p className="px-2 py-6 text-[13px] leading-5 text-muted-foreground">
              Headings appear here as you write. Start a line with ##.
            </p>
          ) : (
            headings.map((h, i) => (
              <button
                key={`${h.at}-${i}`}
                onClick={() => onJumpHeading(h.at, h.line)}
                aria-current={activeHeadingLine === h.line ? "true" : undefined}
                className={`block w-full truncate rounded-lg px-2 py-1 text-left zet-trans hover:bg-muted/60 ${
                  activeHeadingLine === h.line ? "bg-muted text-foreground" : "text-foreground/80"
                } ${h.level === 1 ? "font-serif text-[14px] font-semibold" : "text-[13px]"}`}
                style={{ paddingLeft: `${8 + (h.level - 1) * 14}px` }}
              >
                {h.title}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
