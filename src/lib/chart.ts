// Charts from plain data: a ```chart fence with CSV rows, or a
// two-column markdown table. Deterministic and dependency-free —
// the same rows draw the same bars on the page, on the slide and
// (as a native chart) in the .pptx.

export type ChartRow = { label: string; value: number };
export type ChartData = { title?: string; rows: ChartRow[] };

function parseNumber(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/[%€$£\s]/g, "")
    .replace(",", ".");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/** Parse CSV/TSV/semicolon rows of `label, value`. A header row
 *  (non-numeric value) names the series. Returns null when the
 *  data is not honestly chartable — callers show the source. */
export function parseChartData(text: string): ChartData | null {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;
  const rows: ChartRow[] = [];
  let title: string | undefined;
  for (const [i, line] of lines.entries()) {
    const cells = line.split(/[,;\t]/).map((c) => c.trim());
    if (cells.length < 2) return null;
    const value = parseNumber(cells[cells.length - 1]);
    if (value === null) {
      if (i === 0) {
        title = cells[cells.length - 1];
        continue;
      }
      return null;
    }
    rows.push({ label: cells.slice(0, -1).join(", "), value });
  }
  if (rows.length < 2 || rows.length > 24) return null;
  return { title, rows };
}

/** A two-column table whose second column is numeric. */
export function chartFromTable(rows: string[][] | undefined): ChartData | null {
  if (!rows || rows.length < 3) return null;
  if (rows.some((r) => r.length !== 2)) return null;
  const [header, ...body] = rows;
  const parsed: ChartRow[] = [];
  for (const [label, raw] of body) {
    const value = parseNumber(raw);
    if (value === null) return null;
    parsed.push({ label, value });
  }
  if (parsed.length < 2 || parsed.length > 24) return null;
  return { title: header[1], rows: parsed };
}
