import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, Card, Empty, ErrorState, StatCard } from '../../lib/ui/primitives';
import { LocalDateBox, LocalTime } from '../../components/local-date';
import { RefreshButton } from '../../components/refresh-button';
import { Ico } from '../../lib/ui/icons';
import { NewEventButton } from './new-event-button';
import { CalendarGrid, type DayCell } from './calendar-grid';
import { APPOINTMENT_TYPES, TYPE_TONES, type LeadOption } from './constants';

export const metadata: Metadata = { title: 'Calendrier — Haven' };

type Appt = { id: string; title: string; starts_at: string; type: string; done: boolean; lead_id: string | null };

const pad = (n: number) => String(n).padStart(2, '0');
const localKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export default async function CalendarPage({ searchParams }: PageProps<'/appointments'>) {
  const sp = await searchParams;
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');

  const supabase = await createClient();
  const now = new Date();
  const todayK = localKey(now);

  // Which month to show (?month=YYYY-MM), default current month.
  const monthParam = Array.isArray(sp.month) ? sp.month[0] : sp.month ?? '';
  const m = /^(\d{4})-(\d{2})$/.exec(monthParam);
  const calYear = m ? Number(m[1]) : now.getFullYear();
  const calMonth = m ? Number(m[2]) - 1 : now.getMonth();

  const first = new Date(calYear, calMonth, 1);
  // Start the grid on the Monday on/before the 1st.
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
  const gridEnd = new Date(start);
  gridEnd.setDate(start.getDate() + 42);

  // Appointments visible in the grid window (RLS-scoped), with a day of margin:
  // the agent's time zone may put an event on the neighbouring day.
  const from = new Date(start);
  from.setDate(from.getDate() - 1);
  gridEnd.setDate(gridEnd.getDate() + 1);
  const { data: apptData, error: failure } = await supabase
    .from('appointments')
    .select('id, title, starts_at, type, done, lead_id')
    .gte('starts_at', from.toISOString())
    .lt('starts_at', gridEnd.toISOString())
    .order('starts_at', { ascending: true });
  const appts = (apptData ?? []) as Appt[];

  const { data: leadData } = await supabase.from('leads').select('id, name').order('name');
  const leads = (leadData ?? []) as LeadOption[];
  const leadName = new Map(leads.map((l) => [l.id, l.name]));

  const monthEvents = appts.filter((a) => {
    const d = new Date(a.starts_at);
    return d.getFullYear() === calYear && d.getMonth() === calMonth;
  });
  const nowIso = now.toISOString();
  const upcoming = monthEvents.filter((a) => !a.done && a.starts_at >= nowIso).length;
  const past = monthEvents.filter((a) => !a.done && a.starts_at < nowIso).length;
  const effectues = monthEvents.filter((a) => a.done).length;

  const monthLabel = first.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const prevMonth = new Date(calYear, calMonth - 1, 1);
  const nextMonth = new Date(calYear, calMonth + 1, 1);
  const monthHref = (d: Date) => `/appointments?month=${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

  // The sixth week shows only when the month reaches it.
  const shownDays = days[35].getMonth() === calMonth ? days : days.slice(0, 35);
  const dayCells: DayCell[] = shownDays.map((d) => ({ key: localKey(d), dayNum: d.getDate(), out: d.getMonth() !== calMonth }));

  return (
    <AppShell active="calendar" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Calendrier"
        desc="Organisez vos visites, appels et réunions."
        actions={<NewEventButton leads={leads} defaultDate={todayK} />}
      />

      <div className="grid stat-cards">
        <StatCard icon="calendar" value={upcoming} label="À venir" sub="Ce mois-ci" />
        <StatCard icon="clock" tone="gold" value={past} label="Passés, non faits" sub="Ce mois-ci" />
        <StatCard icon="check" value={effectues} label="Effectués" sub="Ce mois-ci" />
      </div>

      <section className="card cal-card">
        <div className="toolbar cal-bar">
          <div className="inline">
            <Link scroll={false} className="icon-btn" href={monthHref(prevMonth)} title="Mois précédent" aria-label="Mois précédent">
              <Ico name="left" />
            </Link>
            <h2 aria-live="polite">{monthLabel}</h2>
            <Link scroll={false} className="icon-btn" href={monthHref(nextMonth)} title="Mois suivant" aria-label="Mois suivant">
              <Ico name="chevron" />
            </Link>
          </div>
          <div className="inline">
            <ul className="cal-legend">
              {APPOINTMENT_TYPES.map((t) => (
                <li key={t}>
                  <i className={TYPE_TONES[t]} />
                  {t}
                </li>
              ))}
            </ul>
            <Link scroll={false} className="btn" href="/appointments">
              Aujourd’hui
            </Link>
          </div>
        </div>
        {failure ? (
          <ErrorState action={<RefreshButton />}>Vos rendez-vous n’ont pas pu être chargés. Réessayez.</ErrorState>
        ) : (
          <CalendarGrid key={monthLabel} days={dayCells} events={appts} today={todayK} leads={leads} />
        )}
      </section>

      {failure ? null : (
        <Card title="Agenda du mois" sub={`${monthEvents.length} événement(s)`}>
          {monthEvents.length === 0 ? (
            <Empty>Aucun rendez-vous ce mois-ci.</Empty>
          ) : (
            <div className="agenda">
              {monthEvents.map((e) => {
                const future = !e.done && e.starts_at >= nowIso;
                return (
                  <Link className="list-row link-row" href={`/appointments/${e.id}/edit`} key={e.id}>
                    <LocalDateBox iso={e.starts_at} />
                    <span className="grow">
                      <span className="strong">{e.title}</span>
                      <span className="small muted agenda-sub">
                        <LocalTime iso={e.starts_at} /> · {e.type}
                        {e.lead_id && leadName.has(e.lead_id) ? ` · ${leadName.get(e.lead_id)}` : ''}
                      </span>
                    </span>
                    <span className={`badge ${e.done ? 'green' : future ? 'purple' : 'gray'}`}>{e.done ? 'Effectué' : future ? 'À venir' : 'Passé'}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </Card>
      )}
    </AppShell>
  );
}
