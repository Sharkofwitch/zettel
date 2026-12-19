import { parseChartData, type ChartData } from "@/lib/chart";

// A quiet bar chart in the paper palette: gold bars, ink labels,
// values at the bar ends. No axes theatre — the numbers are the
// point, and they stay readable at slide size.

export function Chart({ data }: { data: ChartData }) {
  const max = Math.max(...data.rows.map((r) => Math.abs(r.value)), 0) || 1;
  const rowH = 34;
  const height = data.rows.length * rowH + 8;
  return (
    <figure
      className="zet-chart not-prose"
      role="img"
      aria-label={
        `Bar chart${data.title ? `: ${data.title}` : ""}. ` +
        data.rows.map((r) => `${r.label} ${r.value}`).join(", ")
      }
    >
      {data.title && <figcaption className="zet-chart-title">{data.title}</figcaption>}
      <svg viewBox={`0 0 720 ${height}`} className="w-full" aria-hidden="true">
        {data.rows.map((row, i) => {
          const y = i * rowH + 4;
          const w = Math.max(2, (Math.abs(row.value) / max) * 400);
          return (
            <g key={i}>
              <text x="0" y={y + 19} className="zet-chart-label">
                {row.label.length > 26 ? `${row.label.slice(0, 25)}…` : row.label}
              </text>
              <rect
                x="210"
                y={y + 4}
                width={w}
                height="20"
                rx="5"
                className={row.value < 0 ? "zet-chart-bar-neg" : "zet-chart-bar"}
              />
              <text x={218 + w} y={y + 19} className="zet-chart-value">
                {row.value}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

export function ChartBlock({ code }: { code: string }) {
  const data = parseChartData(code);
  if (!data) {
    // Not chartable data: show the source honestly instead of
    // drawing something wrong.
    return (
      <div className="not-prose my-5 overflow-hidden rounded-2xl border border-border bg-[var(--code-bg)] px-4 py-3.5">
        <div className="mb-1.5 text-[11px] text-muted-foreground">
          chart — needs rows of <code>label, value</code>
        </div>
        <pre className="whitespace-pre-wrap break-words font-mono text-[13px] leading-[1.65]">
          {code}
        </pre>
      </div>
    );
  }
  return (
    <div className="my-5 rounded-2xl border border-border bg-[var(--code-bg)] px-4 py-3.5">
      <Chart data={data} />
    </div>
  );
}
