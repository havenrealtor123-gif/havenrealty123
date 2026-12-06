import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, Card, Chart } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { num } from '../../lib/ui/format';
import { STAGES } from '../leads/constants';

export const metadata: Metadata = { title: 'Analytics — Haven' };

const PALETTE = ['#3568e8', '#5bb6a2', '#9d83df', '#f2b66b', '#93a5c1', '#e38d9e'];

export default async function AnalyticsPage({ searchParams }: PageProps<'/analytics'>) {
  const sp = await searchParams;
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');

  const supabase = await createClient();
  const period = (Array.isArray(sp.period) ? sp.period[0] : sp.period) === '3' ? 3 : 6;

  const [leadsRes, propsRes, inqRes] = await Promise.all([
    supabase.from('leads').select('id, stage, source, details'),
    supabase.from('properties').select('id, address, status, price, views'),
    supabase.from('inquiries').select('created_at, property_id'),
  ]);
  const leads = (leadsRes.data ?? []) as { id: string; stage: string; source: string; details: { created_at?: string } | null }[];
  const properties = (propsRes.data ?? []) as { id: string; address: string; status: string; price: number; views: number }[];
  const inquiries = (inqRes.data ?? []) as { created_at: string; property_id: string | null }[];

  const won = leads.filter((l) => l.stage === 'Gagné').length;
  const rate = leads.length ? Math.round((won / leads.length) * 100) : 0;
  const totalViews = properties.reduce((s, p) => s + (p.views || 0), 0);

  const kpis: [string, string | number][] = [
    ['Prospects enregistrés', leads.length],
    ['Taux de conversion', `${rate} %`],
    ['Demandes reçues', inquiries.length],
    ['Vues des annonces', num(totalViews)],
  ];

  // Leads per month over the selected period (bar chart).
  // Uses details.created_at when available; counts leads without a date in the
  // current month so they still appear somewhere.
  const labels: string[] = [];
  const values: number[] = [];
  const base = new Date();
  for (let i = period - 1; i >= 0; i--) {
    const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const lbl = d.toLocaleDateString('fr-FR', { month: 'short' });
    labels.push(lbl.charAt(0).toUpperCase() + lbl.slice(1));
    values.push(
      leads.filter((l) => {
        const ca = l.details?.created_at;
        if (ca) return ca.slice(0, 7) === ym;
        // Leads without a date count in the current month.
        return i === 0;
      }).length,
    );
  }

  // Lead sources → donut (conic-gradient).
  const sources = [...new Set(leads.map((l) => l.source || 'Inconnue'))];
  const counts = sources.map((s) => leads.filter((l) => (l.source || 'Inconnue') === s).length);
  let cursor = 0;
  const gradient = counts
    .map((n, i) => {
      const a = cursor;
      cursor += (n / Math.max(1, leads.length)) * 100;
      return `${PALETTE[i % PALETTE.length]} ${a}% ${cursor}%`;
    })
    .join(',');

  return (
    <AppShell active="analytics" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Analytics"
        desc="Mesurez votre performance commerciale et celle de vos annonces."
        actions={
          <>
            <div className="seg">
              <a className={`btn ${period === 6 ? 'active' : ''}`} href="/analytics?period=6">
                6 mois
              </a>
              <a className={`btn ${period === 3 ? 'active' : ''}`} href="/analytics?period=3">
                3 mois
              </a>
            </div>
            <a className="btn primary" href="/analytics/export">
              <Ico name="download" sm />
              Exporter les indicateurs
            </a>
          </>
        }
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 13, marginBottom: 18 }}>
        {kpis.map(([t, v]) => (
          <div className="card pad" key={t}>
            <span className="muted small">{t}</span>
            <div style={{ fontSize: 28, fontWeight: 720, marginTop: 8 }}>{v}</div>
          </div>
        ))}
      </div>

      <div className="grid equal">
        <Card title="Leads par mois" sub="Historique fictif indépendant du CRM courant">
          <Chart values={values} labels={labels} kind="bar" />
        </Card>

        <Card title="Sources des leads" sub="Répartition actuelle">
          <div className="donut-wrap">
            <div className="donut" style={{ background: gradient ? `conic-gradient(${gradient})` : 'var(--line)' }}>
              <div className="donut-label">
                <strong>{leads.length}</strong>
                <span className="small muted">leads</span>
              </div>
            </div>
            <div className="donut-legend">
              {sources.map((s, i) => (
                <div className="inline" key={s}>
                  <span style={{ width: 9, height: 9, background: PALETTE[i % PALETTE.length], borderRadius: '50%' }} />
                  <span className="grow small">{s}</span>
                  <strong className="small">{counts[i]}</strong>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card title="Conversion commerciale" sub="Entonnoir par étape du pipeline">
          <div className="stack">
            {STAGES.map((s, i) => {
              const n = leads.filter((l) => STAGES.indexOf(l.stage) >= i).length;
              const pct = leads.length ? (n / leads.length) * 100 : 0;
              return (
                <div key={s}>
                  <div className="inline" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                    <span className="small">{s}</span>
                    <strong>{n}</strong>
                  </div>
                  <div className="progress">
                    <i style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card
          title="Performance des annonces"
          action={
            <Link className="btn ghost" href="/properties">
              Voir les biens
            </Link>
          }
        >
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Annonce</th>
                  <th>Vues</th>
                  <th>Demandes</th>
                </tr>
              </thead>
              <tbody>
                {properties
                  .slice()
                  .sort((a, b) => (b.views || 0) - (a.views || 0))
                  .slice(0, 6)
                  .map((p) => {
                    const demands = inquiries.filter((q) => q.property_id === p.id).length;
                    return (
                      <tr key={p.id}>
                        <td>
                          <Link className="text-link" href={`/properties/${p.id}`}>
                            {p.address}
                          </Link>
                        </td>
                        <td className="mono">{num(p.views || 0)}</td>
                        <td className="mono">{demands}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
