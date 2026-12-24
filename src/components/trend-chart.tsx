'use client';

import { useId, useState } from 'react';

const W = 520, H = 230, L = 32, R = 12, T = 12, B = 32;

/** Whole-number axis: these charts count people, never half a lead. */
function axis(max: number) {
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((s) => s * 4 >= max) ?? Math.ceil(max / 4);
  return [0, 1, 2, 3, 4].map((i) => i * step);
}

/** Smooth line that never overshoots its points (monotone cubic). */
function path(points: [number, number][]) {
  const n = points.length;
  const d = points.slice(1).map((p, i) => (p[1] - points[i][1]) / (p[0] - points[i][0]));
  const m = points.map((_, i) => {
    if (i === 0) return d[0] ?? 0;
    if (i === n - 1) return d[n - 2] ?? 0;
    return d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  });
  return points.reduce((out, [x, y], i) => {
    if (i === 0) return `M${x},${y}`;
    const [px, py] = points[i - 1];
    const h = (x - px) / 3;
    return `${out}C${px + h},${py + m[i - 1] * h} ${x - h},${y - m[i] * h} ${x},${y}`;
  }, '');
}

/** Current period (green line and area) against the previous one (dashed). */
export function TrendChart({ values, previous, labels, previousLabels, unit }: {
  values: number[]; previous: number[]; labels: string[]; previousLabels: string[]; unit: string;
}) {
  const fill = useId();
  const [at, setAt] = useState<number | null>(null);
  const ticks = axis(Math.max(1, ...values, ...previous));
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, values.length - 1);
  const y = (v: number) => T + (H - T - B) * (1 - v / ticks[4]);
  const line = path(values.map((v, i) => [x(i), y(v)]));
  const last = values.length - 1;

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    setAt(Math.max(0, Math.min(last, Math.round(((px - L) / (W - L - R)) * last))));
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    setAt((i) => Math.max(0, Math.min(last, (i ?? last) + (e.key === 'ArrowRight' ? 1 : -1))));
  };

  return (
    <div className="trend-chart">
      <svg
        className="chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        tabIndex={0}
        aria-label={labels.map((l, i) => `${l} : ${values[i]} ${unit}`).join(', ')}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setAt(null)}
        onFocus={() => setAt((i) => i ?? last)}
        onBlur={() => setAt(null)}
        onKeyDown={onKeyDown}
      >
        <defs>
          <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--chart-1)" stopOpacity=".26" />
            <stop offset="1" stopColor="var(--chart-1)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line className="gridline" x1={L} x2={W - R} y1={y(t)} y2={y(t)} />
            <text x={L - 9} y={y(t) + 4} textAnchor="end">{t}</text>
          </g>
        ))}
        {/* The key replays the drawing when the period changes. */}
        <g key={labels.join()}>
          <path className="chart-area" d={`${line}L${x(last)},${H - B}L${L},${H - B}Z`} fill={`url(#${fill})`} />
          <path className="chart-prev" d={path(previous.map((v, i) => [x(i), y(v)]))} />
          <path className="chart-line" d={line} pathLength={1} />
        </g>
        {at !== null ? <line className="chart-cross" x1={x(at)} x2={x(at)} y1={T} y2={H - B} /> : null}
        {values.map((v, i) => (
          <circle className={`chart-dot ${at === i ? 'on' : ''}`} key={i} cx={x(i)} cy={y(v)} r={at === i ? 6 : 4} />
        ))}
        {labels.map((l, i) => (
          <text key={l + i} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === last ? 'end' : 'middle'}>{l}</text>
        ))}
      </svg>
      {at !== null ? (
        <div
          className="chart-tip"
          aria-hidden="true"
          style={{
            left: `${(x(at) / W) * 100}%`,
            top: `${(y(Math.max(values[at], previous[at])) / H) * 100}%`,
            '--shift': at === 0 ? '-12%' : at === last ? '-88%' : '-50%',
          } as React.CSSProperties}
        >
          <span><i className="key-now" />{labels[at]} <b>{values[at]}</b></span>
          <span><i className="key-prev" />{previousLabels[at]} <b>{previous[at]}</b></span>
        </div>
      ) : null}
    </div>
  );
}
