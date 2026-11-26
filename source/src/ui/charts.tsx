// Small, dependency-free SVG charts (Recharts was specified but is not installable offline here).
import { useState } from 'react';

export const SERIES_COLORS = ['#7C83FF', '#27C5A8', '#F59E0B', '#EF6F9A', '#38BDF8', '#A3E635'];
type S = { name: string; values: (number | null)[]; color?: string };

function niceMax(v: number) { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }

export function LineChart({ labels, series, height = 220, yMin, yMax, target, unit = '', ariaLabel }: { labels: string[]; series: S[]; height?: number; yMin?: number; yMax?: number; target?: number; unit?: string; ariaLabel: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = height, L = 40, R = 12, T = 12, B = 28;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v != null));
  const lo = yMin ?? Math.min(0, ...all); const hi = yMax ?? niceMax(Math.max(...all, target ?? 0, 1));
  const x = (i: number) => L + (labels.length <= 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (labels.length - 1));
  const y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (hi - lo || 1));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => lo + (hi - lo) * f);
  const step = Math.ceil(labels.length / 8);
  if (!labels.length) return <div className="chart-empty">No data for this period</div>;
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} onMouseLeave={() => setHover(null)}>
        {ticks.map((t, i) => <g key={i}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" /><text x={L - 6} y={y(t) + 4} className="axis" textAnchor="end">{Number.isInteger(t) ? t : t.toFixed(1)}</text></g>)}
        {labels.map((l, i) => i % step === 0 && <text key={i} x={x(i)} y={H - 8} className="axis" textAnchor="middle">{l}</text>)}
        {target != null && <g><line x1={L} x2={W - R} y1={y(target)} y2={y(target)} className="target" /><text x={W - R} y={y(target) - 4} textAnchor="end" className="axis target-t">Target {target}{unit}</text></g>}
        {series.map((s, si) => {
          const c = s.color || SERIES_COLORS[si % SERIES_COLORS.length];
          const pts = s.values.map((v, i) => (v == null ? null : [x(i), y(v)] as const)).filter(Boolean) as (readonly [number, number])[];
          const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
          return <g key={si}><path d={d} fill="none" stroke={c} strokeWidth={2.4} strokeLinejoin="round" />{pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={pts.length > 30 ? 0 : 3.2} fill={c} />)}</g>;
        })}
        {labels.map((_, i) => <rect key={i} x={x(i) - (W - L - R) / labels.length / 2} y={T} width={(W - L - R) / Math.max(1, labels.length)} height={H - T - B} fill="transparent" onMouseEnter={() => setHover(i)} />)}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} className="hover-l" />}
      </svg>
      {hover != null && <div className="chart-tip"><b>{labels[hover]}</b>{series.map((s, si) => <div key={si}><i style={{ background: s.color || SERIES_COLORS[si % SERIES_COLORS.length] }} />{s.name}: {s.values[hover] ?? '—'}{unit}</div>)}</div>}
      {series.length > 1 && <Legend series={series} />}
    </div>
  );
}

export function BarChart({ labels, series, height = 220, unit = '', stacked = false, ariaLabel, max }: { labels: string[]; series: S[]; height?: number; unit?: string; stacked?: boolean; ariaLabel: string; max?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = height, L = 40, R = 12, T = 12, B = 28;
  const totals = labels.map((_, i) => stacked ? series.reduce((a, s) => a + (s.values[i] || 0), 0) : Math.max(...series.map((s) => s.values[i] || 0)));
  const hi = max ?? niceMax(Math.max(...totals, 1));
  const bw = (W - L - R) / Math.max(1, labels.length);
  const y = (v: number) => T + (H - T - B) * (1 - v / hi);
  const step = Math.ceil(labels.length / 10);
  if (!labels.length) return <div className="chart-empty">No data for this period</div>;
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} onMouseLeave={() => setHover(null)}>
        {[0, 0.5, 1].map((f, i) => <g key={i}><line x1={L} x2={W - R} y1={y(hi * f)} y2={y(hi * f)} className="grid" /><text x={L - 6} y={y(hi * f) + 4} className="axis" textAnchor="end">{+(hi * f).toFixed(1)}</text></g>)}
        {labels.map((l, i) => {
          const gx = L + i * bw; let acc = 0;
          const inner = stacked ? bw * 0.6 : (bw * 0.7) / series.length;
          return <g key={i} onMouseEnter={() => setHover(i)}>
            <rect x={gx} y={T} width={bw} height={H - T - B} fill={hover === i ? 'var(--hover)' : 'transparent'} />
            {series.map((s, si) => {
              const v = s.values[i] || 0; const c = s.color || SERIES_COLORS[si % SERIES_COLORS.length];
              if (stacked) { const yy = y(acc + v); const hh = y(acc) - yy; acc += v; return <rect key={si} x={gx + bw * 0.2} y={yy} width={inner} height={Math.max(0, hh)} rx={3} fill={c} />; }
              return <rect key={si} x={gx + bw * 0.15 + si * inner} y={y(v)} width={Math.max(1, inner - 2)} height={Math.max(0, H - B - y(v))} rx={3} fill={c} />;
            })}
            {i % step === 0 && <text x={gx + bw / 2} y={H - 8} className="axis" textAnchor="middle">{l}</text>}
          </g>;
        })}
      </svg>
      {hover != null && <div className="chart-tip"><b>{labels[hover]}</b>{series.map((s, si) => <div key={si}><i style={{ background: s.color || SERIES_COLORS[si % SERIES_COLORS.length] }} />{s.name}: {+(s.values[hover] || 0).toFixed(1)}{unit}</div>)}</div>}
      {series.length > 1 && <Legend series={series} />}
    </div>
  );
}
function Legend({ series }: { series: S[] }) {
  return <div className="legend">{series.map((s, i) => <span key={i}><i style={{ background: s.color || SERIES_COLORS[i % SERIES_COLORS.length] }} />{s.name}</span>)}</div>;
}
export function Ring({ value, size = 64, label, color = '#7C83FF' }: { value: number; size?: number; label?: string; color?: string }) {
  const r = size / 2 - 6; const c = 2 * Math.PI * r; const v = Math.max(0, Math.min(100, value || 0));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label || 'Progress'} ${Math.round(v)}%`} className="ring">
      <circle cx={size / 2} cy={size / 2} r={r} className="ring-bg" strokeWidth={6} fill="none" />
      <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={6} fill="none" strokeDasharray={`${(c * v) / 100} ${c}`} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="52%" dominantBaseline="middle" textAnchor="middle" className="ring-t">{Math.round(v)}%</text>
    </svg>
  );
}
