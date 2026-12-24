import Link from 'next/link';
import { createClient } from '../lib/supabase/server';
import { Ico } from '../lib/ui/icons';
import { PageHead, Card, StatusBadge, Empty, ErrorState } from '../lib/ui/primitives';
import { compact, dateFmt, relativeTime, todayKey, localeFrom } from '../lib/ui/format';
import { Roofline } from '../lib/ui/roofline';
import { CountUp } from '../components/count-up';
import { RefreshButton } from '../components/refresh-button';
import { LocalDateBox, LocalTime } from '../components/local-date';
import { TaskCheck } from './tasks/task-check';
import { DashboardActivity, type MonthCount } from './dashboard-activity';

type Property = { id: string; status: string; price: number; address: string };
type Lead = { id: string; name: string; stage: string; temperature: string; details: { created_at?: string } | null };
type Task = { id: string; title: string; due: string | null; done: boolean; lead_id: string | null; priority: string };
type Appt = { id: string; title: string; starts_at: string; done: boolean; lead_id: string | null; type: string };
type Inquiry = { id: string; kind: string; message: string; created_at: string; lead_id: string | null; property_id: string | null };

const kindIcon = (k: string) => (k === 'Visite' ? 'calendar' : k === 'Vente / estimation' ? 'home' : 'mail');

/** Leads added in each of the last twelve months, oldest first. */
function leadsByMonth(leads: Lead[]): { months: MonthCount[]; undated: number } {
  const counts = new Map<string, number>();
  let undated = 0;
  for (const l of leads) {
    const month = l.details?.created_at?.slice(0, 7);
    if (month) counts.set(month, (counts.get(month) ?? 0) + 1);
    else undated++;
  }
  const now = new Date();
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    const label = d.toLocaleDateString('fr-FR', { month: 'short' });
    return {
      label: label.charAt(0).toUpperCase() + label.slice(1),
      count: counts.get(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`) ?? 0,
    };
  });
  return { months, undated };
}

function Greeting({ displayName, place }: { displayName: string; place?: string }) {
  const longDate = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <PageHead
      title={`Bonjour, ${displayName.split(' ')[0]} 👋`}
      desc={
        <>
          Voici ce qui se passe dans votre activité immobilière aujourd’hui.
          <span className="dash-date">
            <Ico name="calendar" sm /> {longDate}
            {place ? ` · ${place}` : ''}
          </span>
        </>
      }
      actions={
        <>
          <Link className="btn" href="/properties/new">
            <Ico name="plus" />
            Ajouter un bien
          </Link>
          <Link className="btn primary" href="/leads/new">
            <Ico name="plus" />
            Nouveau lead
          </Link>
        </>
      }
    />
  );
}

/** Same layout as the dashboard, while its data loads. */
export function DashboardSkeleton({ displayName }: { displayName: string }) {
  return (
    <>
      <Greeting displayName={displayName} />
      <div className="grid kpis" role="status" aria-label="Chargement du dashboard">
        {Array.from({ length: 6 }, (_, i) => (
          <div className="card kpi" key={i}>
            <span className="skeleton tile" />
            <span className="skeleton line short" />
            <span className="skeleton line" />
          </div>
        ))}
      </div>
      <div className="dash-main" aria-hidden="true">
        <div className="card skeleton-card" />
        <div className="card skeleton-card" />
        <div className="card skeleton-card" />
      </div>
    </>
  );
}

/** The signed-in tenant's dashboard. Every figure comes from Supabase (RLS-scoped). */
export async function Dashboard({ displayName }: { displayName: string }) {
  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const today = todayKey();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [propsRes, leadsRes, tasksRes, apptRes, inqRes, profRes] = await Promise.all([
    supabase.from('properties').select('id, status, price, address'),
    supabase.from('leads').select('id, name, stage, temperature, details'),
    supabase.from('tasks').select('id, title, due, done, lead_id, priority'),
    supabase.from('appointments').select('id, title, starts_at, done, lead_id, type'),
    supabase.from('inquiries').select('id, kind, message, created_at, lead_id, property_id').order('created_at', { ascending: false }),
    user ? supabase.from('agent_profiles').select('city, currency, country').eq('user_id', user.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  if ([propsRes, leadsRes, tasksRes, apptRes, inqRes].some((r) => r.error)) {
    return (
      <>
        <Greeting displayName={displayName} />
        <ErrorState action={<RefreshButton />}>Vos données n’ont pas pu être chargées. Vérifiez votre connexion et réessayez.</ErrorState>
      </>
    );
  }

  const properties = (propsRes.data ?? []) as Property[];
  const leads = (leadsRes.data ?? []) as Lead[];
  const tasks = (tasksRes.data ?? []) as Task[];
  const appointments = (apptRes.data ?? []) as Appt[];
  const inquiries = (inqRes.data ?? []) as Inquiry[];
  const leadName = new Map(leads.map((l) => [l.id, l.name]));
  const propAddress = new Map(properties.map((p) => [p.id, p.address]));
  const prof = profRes.data as { city?: string; currency?: string; country?: string } | null;
  const city = (prof?.city ?? '').trim();
  const { currency } = localeFrom(prof?.currency, prof?.country);

  const active = properties.filter((p) => p.status === 'Actif').length;
  const sold = properties.filter((p) => p.status === 'Vendu').length;
  const nouveaux = leads.filter((l) => l.stage === 'Nouveau').length;
  const hot = leads.filter((l) => l.temperature === 'Chaud' && l.stage !== 'Gagné').length;
  const visits = appointments.filter((a) => !a.done && a.starts_at >= nowIso).length;
  const caEstime = properties
    .filter((p) => p.status === 'Sous contrat' || p.status === 'Vendu')
    .reduce((s, p) => s + Number(p.price) * 0.03, 0);

  const kpis: [string, string | number, string, string, string, string][] = [
    ['Biens actifs', active, 'building', '/properties?status=Actif', 'Portefeuille actuel', ''],
    ['Biens vendus', sold, 'check', '/properties?status=Vendu', 'Transactions clôturées', 'gold'],
    ['Nouveaux leads', nouveaux, 'users', '/leads?stage=Nouveau', 'À qualifier', ''],
    ['Visites programmées', visits, 'calendar', '/appointments?when=upcoming', 'À venir', 'gold'],
    ['Leads chauds', hot, 'flame', '/leads?temp=Chaud', 'Priorité commerciale', 'red'],
    ['CA estimé', compact(caEstime, currency), 'coins', '/analytics', 'Commission simulée à 3\u00a0%', 'gold'],
  ];

  const priorityAll = tasks
    .filter((t) => !t.done && t.due != null && t.due <= today)
    .sort((a, b) => (a.due || '').localeCompare(b.due || ''));
  const priority = priorityAll.slice(0, 4);

  const upcoming = appointments
    .filter((a) => !a.done && a.starts_at >= nowIso)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .slice(0, 4);

  const recent = inquiries.slice(0, 5);
  const { months, undated } = leadsByMonth(leads);

  return (
    <>
      <Greeting displayName={displayName} place={city} />

      <div className="grid kpis">
        {kpis.map(([label, value, icon, url, sub, tone]) => (
          <Link className="card kpi" href={url} key={label}>
            <span className={`kpi-icon ${tone}`}>
              <Ico name={icon} />
            </span>
            <span className="kpi-go">
              <Ico name="chevron" sm />
            </span>
            <div className="value">
              <CountUp text={String(value)} />
            </div>
            <div className="kpi-label">{label}</div>
            <div className="tiny muted">{sub}</div>
          </Link>
        ))}
      </div>

      <div className="dash-main">
        <DashboardActivity months={months} undated={undated} />

        <Card
          title="Priorités du jour"
          action={
            <Link className="btn ghost" href="/tasks?status=open">
              Toutes les tâches
            </Link>
          }
        >
          {priority.length === 0 ? (
            <Empty>Aucune tâche urgente. Votre journée est dégagée.</Empty>
          ) : (
            <>
              <div className="notice">
                <Ico name="spark" sm />
                <span>
                  {priorityAll.length === 1 ? 'Une tâche' : `${priorityAll.length} tâches`} à traiter aujourd’hui ou en retard.
                </span>
              </div>
              {priority.map((t) => (
                <div className="list-row" key={t.id}>
                  <TaskCheck id={t.id} done={t.done} label={`Terminer : ${t.title}`} />
                  <div className="grow">
                    <Link href={`/tasks/${t.id}/edit`} className="strong">
                      {t.title}
                    </Link>
                    <div className="small muted">
                      {t.lead_id ? leadName.get(t.lead_id) ?? 'Organisation' : 'Organisation'} · {dateFmt(t.due)}
                    </div>
                  </div>
                  <StatusBadge value={t.priority} />
                </div>
              ))}
            </>
          )}
        </Card>

        <Link className="dash-villa" href="/properties?status=Actif">
          <Roofline />
          <strong>Vos biens en vitrine</strong>
          <span>{active === 0 ? 'Aucun bien actif pour l’instant' : active === 1 ? 'Un bien actif dans votre portefeuille' : `${active} biens actifs dans votre portefeuille`}</span>
          <span className="btn gold">
            Voir les propriétés
            <Ico name="arrow" sm />
          </span>
        </Link>
      </div>

      <div className="grid equal">
        <Card
          title="Activités récentes"
          action={
            <Link className="btn ghost" href="/leads">
              Voir les leads
              <Ico name="arrow" sm />
            </Link>
          }
        >
          {recent.length === 0 ? (
            <Empty>Aucune activité récente.</Empty>
          ) : (
            recent.map((q) => {
              const addr = q.property_id ? propAddress.get(q.property_id) : undefined;
              const msg = q.message.length > 60 ? `${q.message.slice(0, 60)}…` : q.message;
              return (
                <Link className="list-row link-row" href={q.lead_id ? `/leads/${q.lead_id}` : '/inquiries'} key={q.id}>
                  <span className="kpi-icon">
                    <Ico name={kindIcon(q.kind)} sm />
                  </span>
                  <div className="grow">
                    <div className="strong">{q.lead_id ? leadName.get(q.lead_id) ?? 'Prospect' : 'Nouvelle demande'}</div>
                    <div className="small muted">
                      {q.kind} · {addr ? `${addr} · ` : ''}
                      {msg}
                    </div>
                  </div>
                  <span className="tiny muted nowrap">{relativeTime(q.created_at)}</span>
                </Link>
              );
            })
          )}
        </Card>

        <Card
          title="Prochains rendez-vous"
          action={
            <Link className="btn ghost" href="/appointments?when=upcoming">
              Calendrier
              <Ico name="arrow" sm />
            </Link>
          }
        >
          {upcoming.length === 0 ? (
            <Empty
              action={
                <Link className="btn" href="/appointments">
                  <Ico name="calendar" sm />
                  Ouvrir le calendrier
                </Link>
              }
            >
              Aucun rendez-vous prévu.
            </Empty>
          ) : (
            upcoming.map((e) => {
              return (
                <Link className="list-row link-row" href={`/appointments/${e.id}/edit`} key={e.id}>
                  <LocalDateBox iso={e.starts_at} />
                  <div className="grow">
                    <div className="strong">{e.title}</div>
                    <div className="small muted">
                      <LocalTime iso={e.starts_at} /> · {e.lead_id ? leadName.get(e.lead_id) ?? 'RDV' : 'RDV'}
                    </div>
                  </div>
                  <StatusBadge value={e.type} />
                </Link>
              );
            })
          )}
        </Card>
      </div>
    </>
  );
}
