// One shortcut table: the keyboard handler and every help surface
// (settings, menus) read from here, so they can never drift apart.

export type ShortcutId =
  | "quickOpen"
  | "search"
  | "newNote"
  | "saveMd"
  | "snapshot"
  | "printPdf"
  | "present"
  | "cycleMode"
  | "bold"
  | "italic"
  | "link"
  | "focus"
  | "typewriter"
  | "library"
  | "outline";

export type Shortcut = {
  id: ShortcutId;
  keys: string; // shown to the user
  label: string;
  // Matching uses e.code where layout/Option would change e.key
  // (Option+T types "†" on macOS, so e.key can never be "t").
  code?: string;
  key?: string;
  mod: boolean; // Cmd or Ctrl
  shift?: boolean;
  alt?: boolean;
  /** Works even while typing in the editor (formatting etc.). */
  inEditor?: boolean;
};

export const SHORTCUTS: Shortcut[] = [
  { id: "quickOpen", keys: "⌘K", label: "Quick open — notes & commands", code: "KeyK", mod: true },
  {
    id: "search",
    keys: "⇧⌘F",
    label: "Search & replace across notes",
    code: "KeyF",
    mod: true,
    shift: true,
  },
  { id: "newNote", keys: "⌥⌘N", label: "New note", code: "KeyN", mod: true, alt: true },
  { id: "library", keys: "⌘\\", label: "Show / hide library", code: "Backslash", mod: true },
  { id: "saveMd", keys: "⌘S", label: "Download markdown", code: "KeyS", mod: true },
  {
    id: "snapshot",
    keys: "⇧⌘S",
    label: "Snapshot this note",
    code: "KeyS",
    mod: true,
    shift: true,
  },
  { id: "printPdf", keys: "⇧⌘P", label: "Print / PDF", code: "KeyP", mod: true, shift: true },
  { id: "present", keys: "F5", label: "Present as slides", code: "F5", mod: false },
  {
    id: "cycleMode",
    keys: "⌥⌘P",
    label: "Cycle write · split · read · live",
    code: "KeyP",
    mod: true,
    alt: true,
  },
  { id: "bold", keys: "⌘B", label: "Bold", code: "KeyB", mod: true, inEditor: true },
  { id: "italic", keys: "⌘I", label: "Italic", code: "KeyI", mod: true, inEditor: true },
  {
    id: "link",
    keys: "⇧⌘K",
    label: "Insert link",
    code: "KeyK",
    mod: true,
    shift: true,
    inEditor: true,
  },
  { id: "focus", keys: "⌘.", label: "Focus mode", code: "Period", mod: true },
  { id: "typewriter", keys: "⌥⌘T", label: "Typewriter mode", code: "KeyT", mod: true, alt: true },
  {
    id: "outline",
    keys: "⇧⌘O",
    label: "Show / hide outline",
    code: "KeyO",
    mod: true,
    shift: true,
  },
];

export function shortcutKeys(id: ShortcutId): string {
  return SHORTCUTS.find((s) => s.id === id)?.keys ?? "";
}

/** The shortcut a keydown event triggers, if any. Shift variants are
 *  checked before plain ones, so ⇧⌘S can never be shadowed by ⌘S. */
export function matchShortcut(e: KeyboardEvent): Shortcut | undefined {
  const mod = e.metaKey || e.ctrlKey;
  const sorted = [...SHORTCUTS].sort(
    (a, b) =>
      Number(b.shift ?? false) +
      Number(b.alt ?? false) -
      (Number(a.shift ?? false) + Number(a.alt ?? false)),
  );
  return sorted.find(
    (s) =>
      s.mod === mod &&
      Boolean(s.shift) === e.shiftKey &&
      Boolean(s.alt) === e.altKey &&
      (s.code ? e.code === s.code : e.key.toLowerCase() === s.key),
  );
}
