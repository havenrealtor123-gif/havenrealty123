import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { CountUp } from '../../components/count-up';
import { RefreshButton } from '../../components/refresh-button';
import { PageHead, Card, Bars, RankBars, StatCard, Empty, ErrorState } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { num } from '../../lib/ui/format';
import { STAGES } from '../leads/constants';

export const metadata: Metadata = { title: 'Analytics — Haven' };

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

  const failed = leadsRes.error || propsRes.error || inqRes.error;
  const kpis = [
    { icon: 'users', tone: '', label: 'Prospects enregistrés', value: num(leads.length) },
    { icon: 'chart', tone: 'gold', label: 'Taux de conversion', value: `${rate} %` },
    { icon: 'inbox', tone: '', label: 'Demandes reçues', value: num(inquiries.length) },
    { icon: 'eye', tone: 'gold', label: 'Vues des annonces', value: num(totalViews) },
  ];

  // Leads per month over the selected period (bar chart).
  // Undated leads are left out, as on the dashboard, and mentioned under the chart.
  const labels: string[] = [];
  const values: number[] = [];
  const base = new Date();
  for (let i = period - 1; i >= 0; i--) {
    const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const lbl = d.toLocaleDateString('fr-FR', { month: 'short' });
    labels.push(lbl.charAt(0).toUpperCase() + lbl.slice(1));
    values.push(leads.filter((l) => l.details?.created_at?.slice(0, 7) === ym).length);
  }

  const undated = leads.filter((l) => !l.details?.created_at).length;

  const sources = [...new Set(leads.map((l) => l.source || 'Non renseignée'))]
    .map((label) => ({ label, value: leads.filter((l) => (l.source || 'Non renseignée') === label).length }))
    .sort((a, b) => b.value - a.value);

  // A lost lead does not say how far it went: it is counted apart, never in the funnel.
  const lost = leads.filter((l) => l.stage === 'Perdu').length;
  const path = STAGES.filter((s) => s !== 'Perdu');
  const funnel = path.map((label, i) => ({ label, value: leads.filter((l) => path.indexOf(l.stage) >= i).length }));

  return (
    <AppShell active="analytics" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Analytics"
        desc="Mesurez votre performance commerciale et celle de vos annonces."
        actions={
          <a className="btn primary" href="/analytics/export">
            <Ico name="download" sm />
            Exporter les indicateurs
          </a>
        }
      />

      {failed ? (
        <section className="card">
          <ErrorState action={<RefreshButton />}>Vos indicateurs n’ont pas pu être chargés. Réessayez.</ErrorState>
        </section>
      ) : (
        <>
          <div className="grid stat-cards four">
            {kpis.map((k) => (
              <StatCard key={k.label} icon={k.icon} tone={k.tone} label={k.label} value={<CountUp text={k.value} />} />
            ))}
          </div>

          <div className="grid equal">
            <Card
              title="Leads par mois"
              sub="Nouveaux leads enregistrés"
              action={
                <div className="seg">
                  {[6, 3].map((n) => (
                    <Link scroll={false} className={`btn ${period === n ? 'active' : ''}`} aria-current={period === n ? 'true' : undefined} href={`/analytics?period=${n}`} key={n}>
                      {n} mois
                    </Link>
                  ))}
                </div>
              }
            >
              {values.some(Boolean) ? (
                <Bars key={period} values={values} labels={labels} unit="lead(s)" />
              ) : (
                <Empty>Aucun nouveau lead sur cette période.</Empty>
              )}
              {undated ? <p className="small muted">{undated} lead(s) sans date de création ne sont pas comptés ici.</p> : null}
            </Card>

            <Card title="Sources des leads" sub={`Répartition actuelle · ${leads.length} lead(s)`}>
              {leads.length ? <RankBars rows={sources} total={leads.length} /> : <Empty>Aucun lead pour l’instant.</Empty>}
            </Card>

            <Card title="Conversion commerciale" sub="Leads ayant atteint chaque étape">
              {leads.length ? (
                <>
                  <RankBars rows={funnel} total={leads.length} />
                  <div className="funnel-lost">
                    <RankBars rows={[{ label: 'Perdus', value: lost, tone: 'lost' }]} total={leads.length} />
                  </div>
                </>
              ) : (
                <Empty>Aucun lead pour l’instant.</Empty>
              )}
            </Card>

            <Card
              title="Performance des annonces"
              sub="Les plus vues"
              action={
                <Link className="btn ghost" href="/properties">
                  Voir les biens
                </Link>
              }
            >
              {properties.length ? (
                <div className="table-wrap flush">
                  <table>
                    <thead>
                      <tr>
                        <th>Annonce</th>
                        <th className="num">Vues</th>
                        <th className="num">Demandes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {properties
                        .slice()
                        .sort((x, y) => (y.views || 0) - (x.views || 0))
                        .slice(0, 6)
                        .map((p) => (
                          <tr key={p.id}>
                            <td>
                              <Link className="text-link" href={`/properties/${p.id}`}>
                                {p.address}
                              </Link>
                            </td>
                            <td className="num">{num(p.views || 0)}</td>
                            <td className="num">{inquiries.filter((q) => q.property_id === p.id).length}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty>Aucune propriété pour l’instant.</Empty>
              )}
            </Card>
          </div>
        </>
      )}
    </AppShell>
  );
}
