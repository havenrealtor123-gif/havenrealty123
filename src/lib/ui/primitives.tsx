// Shared presentational building blocks, reproducing the markup and class names
// the prototype emits (public/assets/js/app.js), so the real pages use the exact
// same CSS (public/assets/css/style.css) and look identical.

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Ico } from './icons';
import { initials } from './format';
import { Roofline } from './roofline';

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
  id,
  title,
  sub,
  action,
  children,
}: {
  id?: string;
  title: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="card pad" id={id}>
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
  Froid: 'cold',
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

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <Roofline />
      <p>{children}</p>
      {action}
    </div>
  );
}

/** A figure with its icon. With `href` it is also a filter; `current` marks the one in use. */
export function StatCard({ icon, tone = '', value, label, sub, href, current = false }: {
  icon: string; tone?: string; value: ReactNode; label: ReactNode; sub?: ReactNode; href?: string; current?: boolean;
}) {
  const body = (
    <>
      <span className={`kpi-icon ${tone}`}>
        <Ico name={icon} />
      </span>
      <span className="grow">
        <span className="value">{value}</span>
        <span className="kpi-label">{label}</span>
        {sub ? <span className="tiny muted">{sub}</span> : null}
      </span>
      {href ? <Ico name="chevron" sm /> : null}
    </>
  );
  return href ? (
    <Link className={`card stat-card ${current ? 'current' : ''}`} href={href} scroll={false} aria-current={current ? 'true' : undefined}>
      {body}
    </Link>
  ) : (
    <div className="card stat-card">{body}</div>
  );
}

/** AI score out of 100, as a ring. */
export function ScoreRing({ score }: { score: number }) {
  const value = Math.max(0, Math.min(100, score));
  return (
    <div className="score-ring" role="img" aria-label={`Score IA : ${score} sur 100`}>
      <svg viewBox="0 0 72 72" aria-hidden="true">
        <circle cx="36" cy="36" r="31" />
        <circle className="score-ring-value" cx="36" cy="36" r="31" pathLength={100} strokeDasharray={`${value} 100`} />
      </svg>
      <span aria-hidden="true">
        <strong>{score}</strong>
        <small>Score IA</small>
      </span>
    </div>
  );
}

/** Page numbers of a list; nothing when everything fits on one page. */
export function Pager({ page, totalPages, href }: { page: number; totalPages: number; href: (page: number) => string }) {
  if (totalPages <= 1) return null;
  const shown = [...new Set([1, page - 1, page, page + 1, totalPages])].filter((n) => n >= 1 && n <= totalPages).sort((a, b) => a - b);
  return (
    <nav className="pager" aria-label="Pages">
      {page > 1 ? (
        <Link className="btn" href={href(page - 1)} aria-label="Page précédente">
          <Ico name="left" sm />
        </Link>
      ) : null}
      {shown.map((n, i) => (
        <span key={n}>
          {i > 0 && n - shown[i - 1] > 1 ? <i>…</i> : null}
          <Link className={`btn ${n === page ? 'primary' : ''}`} href={href(n)} aria-label={`Page ${n}`} aria-current={n === page ? 'page' : undefined}>
            {n}
          </Link>
        </span>
      ))}
      {page < totalPages ? (
        <Link className="btn" href={href(page + 1)} aria-label="Page suivante">
          <Ico name="chevron" sm />
        </Link>
      ) : null}
    </nav>
  );
}

/** Shown when data could not be read: never pass a failure off as "nothing here". */
export function ErrorState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="card empty error-state" role="alert">
      <Roofline />
      <p>{children}</p>
      {action}
    </div>
  );
}

/** Bars over time, each with its figure; the tallest one sets the scale. */
export function Bars({ values, labels, unit }: { values: number[]; labels: string[]; unit: string }) {
  const max = Math.max(1, ...values);
  return (
    <ul className="bars">
      {values.map((v, i) => (
        <li key={labels[i]} title={`${labels[i]} : ${v} ${unit}`}>
          <strong>{v}</strong>
          <span className="bar-track" aria-hidden="true">
            <i style={{ height: `${(v / max) * 100}%` }} />
          </span>
          <span className="small muted">{labels[i]}</span>
        </li>
      ))}
    </ul>
  );
}

/** Named quantities as horizontal bars, share of `total` included. */
export function RankBars({ rows, total }: { rows: { label: string; value: number; tone?: string }[]; total: number }) {
  return (
    <ul className="rank-bars">
      {rows.map((r) => {
        const share = total ? Math.round((r.value / total) * 100) : 0;
        return (
          <li key={r.label} className={r.tone}>
            <span>{r.label}</span>
            <span className="rank-value">
              <strong>{r.value}</strong> <span className="small muted">{share} %</span>
            </span>
            <span className="progress" aria-hidden="true">
              <i style={{ width: `${share}%` }} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
