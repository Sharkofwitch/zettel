// Note library: many notes, additively stored next to the original
// single-document keys. `zet.tel:doc` / `zet.tel:name` stay readable
// and are mirrored from the active note, so older builds and links
// keep working. Migration copies, never deletes.

export type Note = {
  id: string;
  name: string; // file-style name, e.g. "zettel.md"
  text: string;
  createdAt: number;
  updatedAt: number;
};

export type Library = { version: 1; notes: Note[]; activeId: string };

export const LIBRARY_KEY = "zet.tel:library:v1";

export function newNoteId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export function makeNote(name: string, text: string): Note {
  const now = Date.now();
  return { id: newNoteId(), name, text, createdAt: now, updatedAt: now };
}

/** Title shown in lists: first heading, else the file name. */
export function noteTitle(note: Pick<Note, "name" | "text">): string {
  const m = note.text.match(/^#{1,6}\s+(.+)$/m);
  if (m) return m[1].replace(/[*_`[\]]/g, "").trim() || note.name;
  return note.name.replace(/\.md$/i, "") || "Untitled";
}

export function noteSnippet(text: string): string {
  return (
    text
      .replace(/<!--[\s\S]*?-->/g, " ")
      // Code and maths are not excerpt prose: fenced blocks, inline
      // code and display maths used to leak into the library list.
      .replace(/```[\s\S]*?(?:```|$)/g, " ")
      .replace(/~~~[\s\S]*?(?:~~~|$)/g, " ")
      .replace(/\$\$[\s\S]*?\$\$/g, " ")
      .replace(/`[^`\n]*`/g, " ")
      .replace(/^#{1,6}\s+.*$/gm, " ")
      .replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (_m, t, label) => label || t)
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      // Tags belong in the tag row, not inside the excerpt.
      .replace(/(?<![\w#])#[A-Za-z][\w/-]*/g, " ")
      .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, " ")
      .replace(/[#>*`_~[\]()!-]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 140)
  );
}

/** A file name no other note uses. Generic names (untitled, shared,
 *  a template id) take the note's first heading when there is one;
 *  collisions get a counter. Export file names stay identity-safe:
 *  two notes never download under the same name. */
export function uniqueNoteName(name: string, text: string, existing: Iterable<string>): string {
  const taken = new Set([...existing].map((n) => n.toLowerCase()));
  let base = (name || "untitled.md").replace(/[\\/:*?"<>|]/g, "-").trim() || "untitled.md";
  if (!/\.md$/i.test(base)) base += ".md";
  const generic =
    /^(untitled|shared|pasted|imported|blank|meeting|daily|spec|math|readme)(\.md)?$/i.test(base);
  if (generic) {
    const h1 = text
      .match(/^#\s+(.+)$/m)?.[1]
      ?.replace(/[*_`[\]]/g, "")
      .trim();
    if (h1 && !/^untitled$/i.test(h1)) {
      const slug = h1
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s-]/gu, "")
        .replace(/\s+/g, "-")
        .slice(0, 60);
      if (slug) base = `${slug}.md`;
    }
  }
  if (!taken.has(base.toLowerCase())) return base;
  const stem = base.replace(/\.md$/i, "");
  for (let i = 2; ; i++) {
    const candidate = `${stem}-${i}.md`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/** Rename later duplicates in a loaded library, keeping the first. */
export function dedupeNoteNames(notes: Note[]): Note[] {
  const seen: string[] = [];
  return notes.map((n) => {
    const name = uniqueNoteName(n.name, n.text, seen);
    seen.push(name);
    return name === n.name ? n : { ...n, name };
  });
}

/** Lines outside fenced code blocks, with their offsets. */
export function proseLines(text: string): { line: string; at: number; index: number }[] {
  const out: { line: string; at: number; index: number }[] = [];
  let inFence = false;
  let offset = 0;
  const lines = text.split("\n");
  lines.forEach((line, index) => {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    else if (!inFence) out.push({ line, at: offset, index });
    offset += line.length + 1;
  });
  return out;
}

export type Heading = { level: number; title: string; at: number; line: number };

export function outlineOf(text: string): Heading[] {
  const out: Heading[] = [];
  const lines = text.split("\n");
  let inFence = false;
  let offset = 0;
  lines.forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    if (!inFence) {
      const m = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
      if (m)
        out.push({
          level: m[1].length,
          title: m[2].replace(/[*_`]/g, "").trim(),
          at: offset,
          line: i + 1,
        });
      // Setext headings (text underlined with === or ---). A --- after
      // a blank line is a slide break, not a heading.
      else if (
        /^=+\s*$/.test(line) &&
        i > 0 &&
        lines[i - 1].trim() &&
        !/^\s*(#|>|[-*+]|\d+\.)/.test(lines[i - 1])
      ) {
        const prevAt = offset - lines[i - 1].length - 1;
        out.push({ level: 1, title: lines[i - 1].trim(), at: prevAt, line: i });
      }
    }
    offset += line.length + 1;
  });
  return out;
}

/** #tags in prose (not headings, not inside code or links). */
export function tagsOf(text: string): string[] {
  const tags = new Set<string>();
  for (const { line } of proseLines(text)) {
    if (/^#{1,6}\s/.test(line)) continue;
    const clean = line.replace(/`[^`]*`/g, "").replace(/\[[^\]]*\]\([^)]*\)/g, "");
    for (const m of clean.matchAll(/(?<![\w#])#([A-Za-z][\w/-]*)/g)) tags.add(m[1].toLowerCase());
  }
  return [...tags].sort();
}

/** [[Wiki link]] targets in prose. */
export function wikiLinksOf(text: string): string[] {
  const out: string[] = [];
  for (const { line } of proseLines(text)) {
    const clean = line.replace(/`[^`]*`/g, "");
    for (const m of clean.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)) out.push(m[1].trim());
  }
  return out;
}

export function findNoteByTitle(notes: Note[], title: string): Note | undefined {
  const wanted = title.trim().toLowerCase();
  return notes.find(
    (n) =>
      noteTitle(n).toLowerCase() === wanted ||
      n.name.replace(/\.md$/i, "").toLowerCase() === wanted,
  );
}

/** Notes that link to the given note with [[...]]. */
export function backlinksOf(notes: Note[], target: Note): Note[] {
  const titles = new Set([
    noteTitle(target).toLowerCase(),
    target.name.replace(/\.md$/i, "").toLowerCase(),
  ]);
  return notes.filter(
    (n) => n.id !== target.id && wikiLinksOf(n.text).some((t) => titles.has(t.toLowerCase())),
  );
}

export type SearchHit = { note: Note; at: number; ctx: string };

export function searchNotes(notes: Note[], query: string, perNote = 6): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const hits: SearchHit[] = [];
  for (const note of notes) {
    const lower = note.text.toLowerCase();
    let i = lower.indexOf(q);
    let count = 0;
    while (i !== -1 && count < perNote) {
      hits.push({
        note,
        at: i,
        ctx: note.text.slice(Math.max(0, i - 42), i + q.length + 42).replace(/\s+/g, " "),
      });
      count++;
      i = lower.indexOf(q, i + q.length);
    }
    if (noteTitle(note).toLowerCase().includes(q) && count === 0) {
      hits.push({ note, at: 0, ctx: noteSnippet(note.text) });
    }
  }
  return hits;
}

/** Word count of the prose: code fences, math and markup excluded. */
export function proseStats(text: string) {
  const prose = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*`_~|]/g, " ");
  const words = prose.split(/\s+/).filter(Boolean).length;
  return {
    words,
    chars: text.length,
    minutes: words === 0 ? 0 : Math.max(1, Math.round(words / 220)),
  };
}

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-");
}

/** A markdown table of contents for the note, ready to insert. */
export function tocMarkdown(text: string): string {
  const headings = outlineOf(text).filter((h) => h.level >= 2);
  if (!headings.length) return "";
  return headings
    .map((h) => `${"  ".repeat(h.level - 2)}- [${h.title}](#${slugify(h.title)})`)
    .join("\n");
}
