/**
 * One-series daily bar chart, server-rendered SVG (no chart library, no client JS).
 * Hover shows the day and value through native <title>; the hidden table is the accessible view.
 */
export function Trend({ title, days, fmt = String, total }: { title: string; days: { day: string; n: number }[]; fmt?: (n: number) => string; total?: string }) {
  const W = 560, H = 140, pad = 22, gap = 2;
  const max = Math.max(1, ...days.map((d) => d.n));
  const bw = (W - gap * (days.length - 1)) / days.length;
  const label = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <section className="card trend">
      <div className="row between"><h2>{title}</h2>{total && <strong className="trend-total">{total}</strong>}</div>
      <svg viewBox={`0 0 ${W} ${H + pad}`} role="img" aria-label={`${title}, last ${days.length} days`} className="trend-svg">
        <line x1="0" x2={W} y1={H} y2={H} className="trend-axis" />
        {days.map((d, i) => {
          const h = d.n ? Math.max(4, (d.n / max) * (H - 8)) : 0;
          const x = i * (bw + gap), bx = x + bw * 0.2, w = bw * 0.6;
          return (
            <g key={d.day}>
              <rect x={x} y={0} width={bw} height={H} className="trend-hit"><title>{`${label(d.day)}: ${fmt(d.n)}`}</title></rect>
              {h > 0 && <path className="trend-bar" d={`M${bx},${H} v${-(h - 4)} q0,-4 4,-4 h${w - 8} q4,0 4,4 v${h - 4} z`} pointerEvents="none" />}
            </g>
          );
        })}
        <text x="0" y={H + 16} className="trend-tick">{label(days[0].day)}</text>
        <text x={W} y={H + 16} textAnchor="end" className="trend-tick">Today</text>
      </svg>
      <table className="sr-only"><caption>{title}</caption><tbody>{days.map((d) => <tr key={d.day}><th scope="row">{label(d.day)}</th><td>{fmt(d.n)}</td></tr>)}</tbody></table>
    </section>
  );
}

/** Fills missing days with zero so the chart always shows a full run of days ending today (IST). */
export function fillDays(rows: { day: string; n: number }[], count: number): { day: string; n: number }[] {
  const by = new Map(rows.map((r) => [r.day, Number(r.n)]));
  const todayIst = new Date(Date.now() + 330 * 60000);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(todayIst.getUTCFullYear(), todayIst.getUTCMonth(), todayIst.getUTCDate() - (count - 1 - i)));
    const day = d.toISOString().slice(0, 10);
    return { day, n: by.get(day) ?? 0 };
  });
}
