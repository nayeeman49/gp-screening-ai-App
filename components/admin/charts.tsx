'use client';
// Small hand-built charts for the admin dashboard.
// Follows the dataviz method: one series = one validated hue (#257de0), no legend box
// (the title names the series), thin marks with 4px rounded data-ends, recessive grid,
// a hover/focus tooltip on every mark, and a table view for every chart.
import { useState } from 'react';

const SERIES = '#257de0';
const SERIES_HOVER = '#1b64be';
const GRID = '#e7e7e7';
const AXIS = '#c2c2c2';
const INK_2 = '#666666';

export interface Datum {
  label: string; // full label (tooltip / table)
  short?: string; // axis tick label
  value: number;
}

function niceMax(v: number) {
  if (v <= 4) return 4;
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / mag;
  const step = n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * mag;
}

/** Bar path with 4px rounded top corners, square at the baseline. */
function barPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export function ChartCard({
  title,
  subtitle,
  data,
  valueLabel,
  children,
}: {
  title: string;
  subtitle?: string;
  data: Datum[];
  valueLabel: string;
  children: React.ReactNode;
}) {
  const [table, setTable] = useState(false);
  return (
    <section className="rounded-lg bg-white p-4 ring-1 ring-black/10">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-[#191919]">{title}</h3>
          {subtitle && <p className="text-xs text-[#666666]">{subtitle}</p>}
        </div>
        <button
          onClick={() => setTable((t) => !t)}
          className="shrink-0 rounded px-2 py-1 text-xs text-[#666666] ring-1 ring-black/10 hover:bg-gray-50"
          aria-pressed={table}
        >
          {table ? 'Chart' : 'Table'}
        </button>
      </div>
      {table ? (
        <div className="max-h-64 overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#e7e7e7] text-left text-xs text-[#666666]">
                <th className="py-1 font-medium">Category</th>
                <th className="py-1 text-right font-medium">{valueLabel}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.label} className="border-b border-[#f3f3f3]">
                  <td className="py-1">{d.label}</td>
                  <td className="py-1 text-right tabular-nums">{d.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}

/** Vertical bars over time with per-bar hover/focus tooltip. */
export function ColumnChart({ data, valueLabel, height = 200 }: { data: Datum[]; valueLabel: string; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = height;
  const m = { t: 8, r: 8, b: 24, l: 28 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const ticks = [0, max / 2, max];
  const band = iw / Math.max(1, data.length);
  const gap = 2;
  const bw = Math.max(2, Math.min(28, band - gap));
  const labelEvery = Math.ceil(data.length / 12);
  const h = hover !== null ? data[hover] : null;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${valueLabel} chart`}>
        {ticks.map((t) => {
          const y = m.t + ih - (t / max) * ih;
          return (
            <g key={t}>
              <line x1={m.l} x2={W - m.r} y1={y} y2={y} stroke={t === 0 ? AXIS : GRID} strokeWidth={1} />
              <text x={m.l - 6} y={y + 3} textAnchor="end" fontSize={10} fill={INK_2}>
                {Math.round(t)}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const bh = (d.value / max) * ih;
          const x = m.l + i * band + (band - bw) / 2;
          const y = m.t + ih - bh;
          return (
            <g key={d.label}>
              {d.value > 0 && <path d={barPath(x, y, bw, bh)} fill={hover === i ? SERIES_HOVER : SERIES} />}
              {/* hit target: the whole band, full height */}
              <rect
                x={m.l + i * band}
                y={m.t}
                width={band}
                height={ih}
                fill="transparent"
                tabIndex={0}
                aria-label={`${d.label}: ${d.value} ${valueLabel}`}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className="outline-none"
              />
              {i % labelEvery === 0 && (
                <text x={m.l + i * band + band / 2} y={H - 8} textAnchor="middle" fontSize={10} fill={INK_2}>
                  {d.short ?? d.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {h && hover !== null && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-md bg-white px-2.5 py-1.5 text-xs shadow-lg ring-1 ring-black/10"
          style={{ left: `${((m.l + hover * band + band / 2) / W) * 100}%`, top: 0 }}
        >
          <div className="text-base font-semibold tabular-nums text-[#191919]">{h.value}</div>
          <div className="flex items-center gap-1.5 whitespace-nowrap text-[#666666]">
            <span className="inline-block h-0.5 w-3" style={{ background: SERIES }} aria-hidden />
            {valueLabel} · {h.label}
          </div>
        </div>
      )}
    </div>
  );
}

/** Horizontal bars with direct value labels; whole row is the hover target. */
export function BarList({ data, valueLabel, onSelect }: { data: Datum[]; valueLabel: string; onSelect?: (d: Datum) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  return (
    <ul className="space-y-[2px]">
      {data.map((d) => (
        <li key={d.label}>
          <button
            type="button"
            onPointerEnter={() => setHover(d.label)}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setHover(d.label)}
            onBlur={() => setHover(null)}
            onClick={() => onSelect?.(d)}
            title={`${d.label}: ${d.value} ${valueLabel} (${Math.round((d.value / total) * 100)}%)`}
            className={`grid w-full grid-cols-[120px_1fr_64px] items-center gap-2 rounded px-1 py-1 text-left text-sm ${
              hover === d.label ? 'bg-gray-50' : ''
            }`}
          >
            <span className="truncate text-[#191919]">{d.label}</span>
            <span className="relative h-3">
              {d.value > 0 && (
                <span
                  className="absolute inset-y-0 left-0 rounded-r"
                  style={{ width: `${(d.value / max) * 100}%`, background: hover === d.label ? SERIES_HOVER : SERIES, minWidth: 4 }}
                />
              )}
            </span>
            <span className="text-right tabular-nums text-[#191919]">
              {d.value}
              <span className="ml-1 text-xs text-[#666666]">{Math.round((d.value / total) * 100)}%</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
