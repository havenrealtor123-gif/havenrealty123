import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, Card, Empty } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';

export const metadata: Metadata = { title: 'Calendrier — Haven' };

type Appt = { id: string; title: string; starts_at: string; done: boolean; lead_id: string | null };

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

  // Appointments visible in the grid window (RLS-scoped).
  const { data: apptData } = await supabase
    .from('appointments')
    .select('id, title, starts_at, done, lead_id')
    .gte('starts_at', start.toISOString())
    .lt('starts_at', gridEnd.toISOString())
    .order('starts_at', { ascending: true });
  const appts = (apptData ?? []) as Appt[];

  const { data: leadData } = await supabase.from('leads').select('id, name');
  const leadName = new Map((leadData ?? []).map((l) => [(l as { id: string }).id, (l as { name: string }).name]));

  // Bucket by local date key.
  const byDay = new Map<string, Appt[]>();
  for (const a of appts) {
    const key = localKey(new Date(a.starts_at));
    const arr = byDay.get(key) ?? [];
    arr.push(a);
    byDay.set(key, arr);
  }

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

  const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  return (
    <AppShell active="calendar" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Calendrier"
        desc="Organisez vos visites, appels et réunions."
        actions={
          <Link className="btn primary" href="/appointments/new">
            <Ico name="plus" />
            Nouvel événement
          </Link>
        }
      />

      <div className="card" style={{ marginBottom: 18 }}>
        <div className="toolbar" style={{ justifyContent: 'space-between' }}>
          <div className="inline">
            <a className="icon-btn" href={monthHref(prevMonth)} title="Mois précédent" aria-label="Mois précédent">
              <Ico name="left" />
            </a>
            <h2 style={{ textTransform: 'capitalize' }}>{monthLabel}</h2>
            <a className="icon-btn" href={monthHref(nextMonth)} title="Mois suivant" aria-label="Mois suivant">
              <Ico name="chevron" />
            </a>
          </div>
          <div className="inline">
            <a className="btn" href="/appointments">
              Aujourd’hui
            </a>
            <span className="small muted">{monthEvents.length} événement(s)</span>
          </div>
        </div>
        <div className="calendar-wrap">
          <div className="calendar">
            {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((x) => (
              <div className="cal-week" key={x}>
                {x}
              </div>
            ))}
            {days.map((d) => {
              const key = localKey(d);
              const ev = byDay.get(key) ?? [];
              const out = d.getMonth() !== calMonth;
              return (
                <div className={`cal-day ${out ? 'out' : ''} ${key === todayK ? 'today' : ''}`} key={key}>
                  <Link className="cal-num" href={`/appointments/new?date=${key}`} aria-label={`Ajouter un événement le ${key}`}>
                    {d.getDate()}
                  </Link>
                  {ev.map((e) => (
                    <Link className={`event ${e.done ? '' : 'green'}`} href={`/appointments/${e.id}/edit`} title={e.title} key={e.id}>
                      {timeOf(e.starts_at)} {e.title}
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid equal">
        <Card title="Agenda du mois">
          {monthEvents.length === 0 ? (
            <Empty>Aucun rendez-vous ce mois-ci.</Empty>
          ) : (
            monthEvents.map((e) => {
              const d = new Date(e.starts_at);
              const mon = d.toLocaleDateString('fr-FR', { month: 'short' }).toUpperCase().replace('.', '');
              const future = !e.done && e.starts_at >= nowIso;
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
                      {timeOf(e.starts_at)} · {e.lead_id ? leadName.get(e.lead_id) ?? 'RDV' : 'RDV'}
                    </div>
                  </div>
                  <span className={`badge ${e.done ? 'green' : future ? 'purple' : 'gray'}`}>
                    {e.done ? 'Effectué' : future ? 'À venir' : 'Passé'}
                  </span>
                </div>
              );
            })
          )}
        </Card>

        <Card title="Récapitulatif" sub="Ce mois-ci">
          {[
            { label: 'À venir', value: upcoming, tone: 'purple' },
            { label: 'Passés (non faits)', value: past, tone: 'gray' },
            { label: 'Effectués', value: effectues, tone: 'green' },
          ].map((r) => (
            <div className="list-row" key={r.label}>
              <span className="grow">
                <span className={`badge ${r.tone}`}>{r.label}</span>
              </span>
              <strong>{r.value}</strong>
            </div>
          ))}
        </Card>
      </div>
    </AppShell>
  );
}
