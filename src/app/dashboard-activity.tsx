'use client';

import { useState } from 'react';
import { Ico } from '../lib/ui/icons';
import { Card, Chart } from '../lib/ui/primitives';

/**
 * "Activité commerciale" card, reproducing the prototype's dashboard chart
 * (app.js `dashboard()`): a period selector (6 / 3 months) that switches between
 * two fictive demo series — the current period (solid blue "Leads" line) and the
 * previous period (dashed grey line) — with the running total and growth. The
 * prototype labels this explicitly as demonstration data ("historique fictif"),
 * so the series are static, matching the prototype pixel-for-pixel.
 */
export function DashboardActivity() {
  const [period, setPeriod] = useState<'6' | '3'>('6');

  const history = period === '6' ? [14, 22, 18, 30, 25, 37] : [30, 25, 37];
  const previous = period === '6' ? [10, 16, 15, 20, 19, 25] : [20, 19, 25];
  const labels = period === '6' ? ['Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'] : ['Oct.', 'Nov.', 'Déc.'];

  const historyTotal = history.reduce((a, b) => a + b, 0);
  const previousTotal = previous.reduce((a, b) => a + b, 0);
  const growth = ((historyTotal / previousTotal - 1) * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 });

  return (
    <Card
      title="Activité commerciale"
      sub="Évolution des leads · historique fictif"
      action={
        <select aria-label="Période" value={period} onChange={(e) => setPeriod(e.target.value as '6' | '3')}>
          <option value="6">6 mois</option>
          <option value="3">3 mois</option>
        </select>
      }
    >
      <div className="inline" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: 27, fontWeight: 720 }}>{historyTotal}</div>
          <div className="trend">
            <Ico name="up" sm /> +{growth} % · données de démonstration
          </div>
        </div>
        <div className="legend">
          <span>
            <i style={{ background: '#3568e8' }} />
            Leads
          </span>
          <span>
            <i style={{ background: '#9caec9' }} />
            Période précédente
          </span>
        </div>
      </div>
      <Chart values={history} labels={labels} kind="line" secondary={previous} />
    </Card>
  );
}
