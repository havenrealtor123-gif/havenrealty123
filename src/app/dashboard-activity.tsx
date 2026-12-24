'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Ico } from '../lib/ui/icons';
import { Card, Empty } from '../lib/ui/primitives';
import { CountUp } from '../components/count-up';
import { TrendChart } from '../components/trend-chart';

export type MonthCount = { label: string; count: number };

/**
 * "Activité commerciale": the leads really added each month, against the same
 * number of months just before. `months` holds the last twelve, oldest first.
 */
export function DashboardActivity({ months, undated }: { months: MonthCount[]; undated: number }) {
  const [period, setPeriod] = useState<3 | 6>(6);
  const now = months.slice(-period);
  const before = months.slice(-2 * period, -period);
  const sum = (list: MonthCount[]) => list.reduce((s, m) => s + m.count, 0);
  const total = sum(now), previous = sum(before);
  const growth = previous ? Math.round((total / previous - 1) * 100) : null;
  const values = now.map((m) => m.count);

  return (
    <Card
      title="Activité commerciale"
      sub="Nouveaux leads par mois"
      action={
        <div className="seg" role="group" aria-label="Période">
          {([6, 3] as const).map((p) => (
            <button type="button" key={p} className={period === p ? 'active' : ''} aria-pressed={period === p} onClick={() => setPeriod(p)}>
              {p} mois
            </button>
          ))}
        </div>
      }
    >
      {total + previous === 0 ? (
        <Empty
          action={
            <Link className="btn" href="/leads">
              Voir les leads
            </Link>
          }
        >
          Aucun lead ajouté sur cette période.
        </Empty>
      ) : (
        <>
          <div className="activity-top">
            <div>
              <div className="figure">
                <CountUp text={String(total)} />
              </div>
              {growth === null ? (
                <div className="small muted">Pas de leads sur la période précédente</div>
              ) : (
                <div className={`trend ${growth < 0 ? 'down' : ''}`}>
                  <Ico name="up" sm /> {growth > 0 ? '+' : ''}
                  {growth} % <span className="muted">par rapport à la période précédente</span>
                </div>
              )}
            </div>
            <div className="legend">
              <span>
                <i className="key-now" />
                Leads
              </span>
              <span>
                <i className="key-prev" />
                Période précédente
              </span>
            </div>
          </div>
          <TrendChart values={values} previous={before.map((m) => m.count)} labels={now.map((m) => m.label)} previousLabels={before.map((m) => m.label)} unit="lead(s)" />
        </>
      )}
      {undated > 0 ? <p className="tiny muted chart-note">{undated} lead(s) sans date de création, non compté(s) ici.</p> : null}
    </Card>
  );
}
