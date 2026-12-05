import Link from 'next/link';
import { createClient } from '../lib/supabase/server';
import { Ico } from '../lib/ui/icons';
import { PageHead, Card, Chart, StatusBadge, Empty } from '../lib/ui/primitives';
import { compact, dateFmt, relativeTime, todayKey } from '../lib/ui/format';

type Property = { id: string; status: string; price: number };
type Lead = { id: string; name: string; stage: string };
type Task = { id: string; title: string; due: string | null; done: boolean; lead_id: string | null };
type Appt = { id: string; title: string; starts_at: string; done: boolean; lead_id: string | null };
type Inquiry = { id: string; kind: string; message: string; created_at: string; lead_id: string | null };

const kindIcon = (k: string) => (k === 'Visite' ? 'calendar' : k === 'Vente / estimation' ? 'dollar' : 'mail');

/**
 * Real dashboard, reproducing the prototype's `dashboard()` layout (KPI grid +
 * two-column cards) with the signed-in tenant's real Supabase data. Metrics that
 * had no real equivalent in the demo (lead temperature, budget) are mapped to
 * real fields (pipeline stage, listing prices).
 */
export async function Dashboard({ displayName }: { displayName: string }) {
  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const today = todayKey();

  const [propsRes, leadsRes, tasksRes, apptRes, inqRes] = await Promise.all([
    supabase.from('properties').select('id, status, price'),
    supabase.from('leads').select('id, name, stage'),
    supabase.from('tasks').select('id, title, due, done, lead_id'),
    supabase.from('appointments').select('id, title, starts_at, done, lead_id'),
    supabase.from('inquiries').select('id, kind, message, created_at, lead_id').order('created_at', { ascending: false }),
  ]);

  const properties = (propsRes.data ?? []) as Property[];
  const leads = (leadsRes.data ?? []) as Lead[];
  const tasks = (tasksRes.data ?? []) as Task[];
  const appointments = (apptRes.data ?? []) as Appt[];
  const inquiries = (inqRes.data ?? []) as Inquiry[];
  const leadName = new Map(leads.map((l) => [l.id, l.name]));

  const active = properties.filter((p) => p.status === 'Actif').length;
  const sold = properties.filter((p) => p.status === 'Vendu').length;
  const nouveaux = leads.filter((l) => l.stage === 'Nouveau').length;
  const nego = leads.filter((l) => l.stage === 'Négociation').length;
  const visits = appointments.filter((a) => !a.done && a.starts_at >= nowIso).length;
  const caEstime = properties
    .filter((p) => p.status === 'Sous contrat' || p.status === 'Vendu')
    .reduce((s, p) => s + Number(p.price) * 0.03, 0);

  const kpis: [string, string | number, string, string, string][] = [
    ['Biens actifs', active, 'building', '/properties?status=Actif', 'Portefeuille actuel'],
    ['Biens vendus', sold, 'check', '/properties?status=Vendu', 'Transactions clôturées'],
    ['Nouveaux leads', nouveaux, 'users', '/leads?stage=Nouveau', 'À qualifier'],
    ['Visites programmées', visits, 'calendar', '/appointments?when=upcoming', 'À venir'],
    ['En négociation', nego, 'flame', '/leads?stage=Négociation', 'Priorité commerciale'],
    ['CA estimé', compact(caEstime), 'dollar', '/analytics', 'Commission simulée à 3 %'],
  ];

  // Monthly inquiries over the last 6 months (real timestamped activity).
  const monthLabels: string[] = [];
  const monthly: number[] = [];
  const base = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const lbl = d.toLocaleDateString('fr-FR', { month: 'short' });
    monthLabels.push(lbl.charAt(0).toUpperCase() + lbl.slice(1));
    monthly.push(inquiries.filter((q) => (q.created_at || '').slice(0, 7) === ym).length);
  }
  const historyTotal = monthly.reduce((a, b) => a + b, 0);
  const last = monthly[5] || 0;
  const prev = monthly[4] || 0;
  const growthNum = prev ? ((last - prev) / prev) * 100 : last ? 100 : 0;
  const growth = growthNum.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

  const priorityAll = tasks
    .filter((t) => !t.done && t.due != null && t.due <= today)
    .sort((a, b) => (a.due || '').localeCompare(b.due || ''));
  const priority = priorityAll.slice(0, 4);

  const upcoming = appointments
    .filter((a) => !a.done && a.starts_at >= nowIso)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .slice(0, 4);

  const recent = inquiries.slice(0, 5);
  const longDate = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <>
      <PageHead
        title={`Bonjour, ${displayName.split(' ')[0]} 👋`}
        desc="Voici ce qui se passe dans votre activité immobilière aujourd’hui."
        actions={
          <>
            <Link className="btn" href="/properties">
              <Ico name="plus" />
              Ajouter un bien
            </Link>
            <Link className="btn primary" href="/leads">
              <Ico name="plus" />
              Nouveau lead
            </Link>
          </>
        }
      />

      <div className="inline muted small" style={{ marginBottom: 13 }}>
        <Ico name="calendar" sm /> {longDate}
      </div>

      <div className="grid kpis">
        {kpis.map(([label, value, icon, url, sub]) => (
          <Link className="card kpi" href={url} key={label}>
            <div className="kpi-top">
              <span className="kpi-icon">
                <Ico name={icon} />
              </span>
              <Ico name="chevron" sm />
            </div>
            <div className="muted small">{label}</div>
            <div className="value mono">{value}</div>
            <div className="tiny muted">{sub}</div>
          </Link>
        ))}
      </div>

      <div className="grid two">
        <div className="stack">
          <Card title="Activité commerciale" sub="Demandes reçues par mois">
            <div className="inline" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 27, fontWeight: 720 }}>{historyTotal}</div>
                <div className="trend">
                  <Ico name="up" sm /> {growthNum >= 0 ? '+' : ''}
                  {growth} % · ce mois-ci
                </div>
              </div>
              <div className="legend">
                <span>
                  <i style={{ background: '#3568e8' }} />
                  Demandes
                </span>
              </div>
            </div>
            <Chart values={monthly} labels={monthLabels} kind="line" />
          </Card>

          <Card
            title="Activités récentes"
            action={
              <Link className="btn ghost" href="/leads">
                <Ico name="arrow" />
                Voir les leads
              </Link>
            }
          >
            {recent.length === 0 ? (
              <Empty>Aucune activité récente.</Empty>
            ) : (
              recent.map((q) => (
                <Link className="list-row" href={q.lead_id ? `/leads/${q.lead_id}` : '/inquiries'} key={q.id}>
                  <span className="kpi-icon">
                    <Ico name={kindIcon(q.kind)} sm />
                  </span>
                  <div className="grow">
                    <div className="strong">{q.lead_id ? leadName.get(q.lead_id) ?? 'Prospect' : 'Nouvelle demande'}</div>
                    <div className="small muted">
                      {q.kind} · {q.message.length > 60 ? `${q.message.slice(0, 60)}…` : q.message}
                    </div>
                  </div>
                  <span className="tiny muted">{relativeTime(q.created_at)}</span>
                </Link>
              ))
            )}
          </Card>
        </div>

        <div className="stack">
          <Card
            title="Priorités du jour"
            action={
              <Link className="btn ghost" href="/tasks?status=open">
                Toutes les tâches
              </Link>
            }
          >
            <div className="notice" style={{ marginBottom: 13 }}>
              <Ico name="spark" sm /> Vous avez {priorityAll.length} tâche(s) à traiter aujourd’hui ou en retard.
            </div>
            {priority.length === 0 ? (
              <Empty>Aucune tâche urgente. 🎉</Empty>
            ) : (
              priority.map((t) => (
                <div className="list-row" key={t.id}>
                  <input className="check" type="checkbox" readOnly aria-label={t.title} />
                  <div className="grow">
                    <Link href={`/tasks/${t.id}/edit`} className="strong">
                      {t.title}
                    </Link>
                    <div className="small muted">
                      {t.lead_id ? leadName.get(t.lead_id) ?? 'Organisation' : 'Organisation'} · {dateFmt(t.due)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </Card>

          <Card
            title="Prochains rendez-vous"
            action={
              <Link className="btn ghost" href="/appointments?when=upcoming">
                Calendrier
              </Link>
            }
          >
            {upcoming.length === 0 ? (
              <Empty>Aucun rendez-vous prévu.</Empty>
            ) : (
              upcoming.map((e) => {
                const d = new Date(e.starts_at);
                const mon = d.toLocaleDateString('fr-FR', { month: 'short' }).toUpperCase().replace('.', '');
                const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
                return (
                  <div className="list-row" key={e.id}>
                    <div className="date-box">
                      <strong>{d.getDate()}</strong>
                      <span>{mon}</span>
                    </div>
                    <div className="grow">
                      <Link href={`/appointments/${e.id}/edit`} className="strong">
                        {e.title}
                      </Link>
                      <div className="small muted">
                        {time} · {e.lead_id ? leadName.get(e.lead_id) ?? 'RDV' : 'RDV'}
                      </div>
                    </div>
                    <StatusBadge value="Visite" />
                  </div>
                );
              })
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
