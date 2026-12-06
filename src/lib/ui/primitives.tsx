// Shared presentational building blocks, reproducing the markup and class names
// the prototype emits (public/assets/js/app.js), so the real pages use the exact
// same CSS (public/assets/css/style.css) and look identical.

import type { ReactNode } from 'react';
import { Ico } from './icons';
import { initials } from './format';

/** Page header: title + description on the left, action buttons on the right. */
export function PageHead({ title, desc, actions }: { title: ReactNode; desc?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {desc ? <p>{desc}</p> : null}
      </div>
      <div className="actions">{actions}</div>
    </div>
  );
}

/** Padded card with a header (title + optional sub) and an optional action slot. */
export function Card({
  title,
  sub,
  action,
  children,
}: {
  title: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="card pad">
      <div className="card-head">
        <div>
          <h2>{title}</h2>
          {sub ? <p className="muted small">{sub}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Badge({ children, tone = '' }: { children: ReactNode; tone?: string }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

const TONES: Record<string, string> = {
  Actif: 'green',
  Vendu: 'gray',
  Loué: 'gray',
  Archivé: 'gray',
  'Sous contrat': 'purple',
  Brouillon: 'gray',
  Chaud: 'red',
  Tiède: 'amber',
  Froid: 'gray',
  Terminé: 'green',
  Terminée: 'green',
  'En cours': 'purple',
  'À faire': 'amber',
  Haute: 'red',
  Moyenne: 'amber',
  Basse: 'gray',
  'Fermé gagné': 'green',
  Gagné: 'green',
  Perdu: 'gray',
  Nouveau: 'amber',
  Contacté: 'purple',
  Qualifié: 'purple',
  Visite: 'green',
  // appointment type (Appel keeps the default blue, as in the prototype)
  Réunion: 'purple',
  Négociation: 'amber',
  // inquiry statuses
  Nouvelle: 'amber',
  Traitée: 'green',
};

export function StatusBadge({ value }: { value: string }) {
  return <Badge tone={TONES[value] || ''}>{value}</Badge>;
}

export function Avatar({ name, photo = '', big = false }: { name: string; photo?: string; big?: boolean }) {
  return (
    <span className={`avatar ${big ? 'big' : ''}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo ? <img src={photo} alt="" /> : initials(name)}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Ico name="search" />
      <p>{children}</p>
    </div>
  );
}

/**
 * SVG chart, reproducing the prototype's `chart()` helper exactly (same viewBox,
 * gridlines, area/line/points for line mode, bars for bar mode, and an optional
 * dashed secondary series).
 */
export function Chart({
  values,
  labels,
  kind = 'line',
  secondary = [],
}: {
  values: number[];
  labels: string[];
  kind?: 'line' | 'bar';
  secondary?: number[];
}) {
  const W = 650,
    H = 230,
    L = 38,
    R = 15,
    T = 12,
    B = 32;
  const max = Math.max(1, ...values, ...secondary);
  const ceil = Math.ceil(max / 10) * 10 || 10;
  const step = (W - L - R) / Math.max(1, values.length - 1);
  const x = (i: number) => L + i * step;
  const y = (v: number) => T + (H - T - B) * (1 - v / ceil);
  const pts = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const grid = [0, 0.25, 0.5, 0.75, 1];

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Graphique">
      {grid.map((f, gi) => (
        <g key={`g${gi}`}>
          <line className="gridline" x1={L} x2={W - R} y1={y(ceil * f)} y2={y(ceil * f)} />
          <text x={L - 8} y={y(ceil * f) + 4} textAnchor="end">
            {Math.round(ceil * f)}
          </text>
        </g>
      ))}
      {kind === 'line' ? (
        <>
          <polygon points={`${L},${H - B} ${pts} ${x(values.length - 1)},${H - B}`} fill="#3568e8" opacity={0.09} />
          {secondary.length ? (
            <polyline
              points={secondary.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
              fill="none"
              stroke="#9caec9"
              strokeWidth={2}
              strokeDasharray="5 5"
            />
          ) : null}
          <polyline points={pts} fill="none" stroke="#3568e8" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          {values.map((v, i) => (
            <circle key={`c${i}`} cx={x(i)} cy={y(v)} r={3.5} fill="#3568e8">
              <title>{`${labels[i]}: ${v}`}</title>
            </circle>
          ))}
        </>
      ) : (
        values.map((v, i) => (
          <rect
            key={`b${i}`}
            x={L + (i * (W - L - R)) / values.length + 10}
            y={y(v)}
            width={(W - L - R) / values.length - 20}
            height={H - B - y(v)}
            rx={5}
            fill="#5880eb"
          >
            <title>{`${labels[i]}: ${v}`}</title>
          </rect>
        ))
      )}
      {labels.map((v, i) => (
        <text
          key={`l${i}`}
          x={kind === 'line' ? x(i) : L + ((i + 0.5) * (W - L - R)) / values.length}
          y={H - 10}
          textAnchor={kind === 'line' ? (i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle') : 'middle'}
        >
          {v}
        </text>
      ))}
    </svg>
  );
}
