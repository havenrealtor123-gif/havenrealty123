import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../lib/supabase/server';
import { Nav } from '../../../components/nav';
import { getAssignees } from '../../../lib/assignees';

export const metadata: Metadata = { title: 'Fiche lead — Haven' };

type Lead = {
  id: string;
  name: string;
  email: string;
  phone: string;
  stage: string;
  source: string;
  notes: string;
  assigned_to: string | null;
};

export default async function LeadDetailPage({ params }: PageProps<'/leads/[id]'>) {
  const { id } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect('/auth/login');
  }

  const { data: leadData } = await supabase
    .from('leads')
    .select('id, name, email, phone, stage, source, notes, assigned_to')
    .eq('id', id)
    .maybeSingle();
  if (!leadData) {
    notFound();
  }
  const lead = leadData as Lead;

  const assignees = await getAssignees();
  const assigneeEmail = lead.assigned_to
    ? assignees.find((a) => a.user_id === lead.assigned_to)?.email ?? null
    : null;

  // Related activity, all scoped to this lead (and the tenant, via RLS).
  const [tasksRes, apptRes, inqRes] = await Promise.all([
    supabase.from('tasks').select('id, title, due, done').eq('lead_id', id).order('due', { ascending: true, nullsFirst: false }),
    supabase.from('appointments').select('id, title, starts_at, done').eq('lead_id', id).order('starts_at', { ascending: true }),
    supabase.from('inquiries').select('id, kind, message, created_at').eq('lead_id', id).order('created_at', { ascending: false }),
  ]);
  const tasks = (tasksRes.data ?? []) as { id: string; title: string; due: string | null; done: boolean }[];
  const appointments = (apptRes.data ?? []) as { id: string; title: string; starts_at: string; done: boolean }[];
  const inquiries = (inqRes.data ?? []) as { id: string; kind: string; message: string; created_at: string }[];

  // Merge the three activity sources into one timeline, most recent first.
  // Tasks are placed by their due date (undated tasks sort to the end).
  type Kind = 'task' | 'appt' | 'inquiry';
  type Event = {
    key: string;
    date: Date | null;
    kind: Kind;
    label: string;
    color: string;
    href: string;
    title: string;
    dateLabel: string;
    detail?: string;
    done?: boolean;
  };

  const events: Event[] = [
    ...tasks.map((t) => ({
      key: `t-${t.id}`,
      date: t.due ? new Date(t.due) : null,
      kind: 'task' as Kind,
      label: 'Tâche',
      color: '#2563eb',
      href: `/tasks/${t.id}/edit`,
      title: t.title,
      dateLabel: t.due ? `échéance ${new Date(t.due).toLocaleDateString('fr-FR')}` : 'sans échéance',
      done: t.done,
    })),
    ...appointments.map((a) => ({
      key: `a-${a.id}`,
      date: new Date(a.starts_at),
      kind: 'appt' as Kind,
      label: 'RDV',
      color: '#7c3aed',
      href: `/appointments/${a.id}/edit`,
      title: a.title,
      dateLabel: new Date(a.starts_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }),
      done: a.done,
    })),
    ...inquiries.map((i) => ({
      key: `i-${i.id}`,
      date: new Date(i.created_at),
      kind: 'inquiry' as Kind,
      label: 'Demande',
      color: '#059669',
      href: `/inquiries/${i.id}/edit`,
      title: i.kind,
      dateLabel: new Date(i.created_at).toLocaleDateString('fr-FR'),
      detail: i.message,
    })),
  ];
  // Most recent first; undated tasks last.
  events.sort((x, y) => (y.date?.getTime() ?? -Infinity) - (x.date?.getTime() ?? -Infinity));
  const now = Date.now();

  const section: React.CSSProperties = { marginTop: 28 };
  const li: React.CSSProperties = { padding: '6px 0', borderBottom: '1px solid #eee' };

  return (
    <main style={{ maxWidth: 720, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <p style={{ margin: 0 }}>
        <Link href="/leads">← Tous les leads</Link>
      </p>
      <h1 style={{ marginBottom: 4 }}>{lead.name}</h1>
      <p style={{ marginTop: 0, color: '#555' }}>
        Étape <strong>{lead.stage}</strong>
        {lead.source ? ` · source ${lead.source}` : ''}
      </p>

      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        <li style={li}>
          Email : <a href={`mailto:${lead.email}`}>{lead.email}</a>
        </li>
        <li style={li}>Téléphone : {lead.phone || '—'}</li>
        <li style={li}>Assigné à : {assigneeEmail ?? '—'}</li>
        {lead.notes ? (
          <li style={{ ...li, whiteSpace: 'pre-wrap' }}>Notes : {lead.notes}</li>
        ) : null}
      </ul>

      <div style={{ marginTop: 16, display: 'flex', flexWrap: 'wrap', gap: 16 }}>
        <Link href={`/leads/${lead.id}/edit`}>Modifier ce lead</Link>
        <Link href={`/tasks?lead=${lead.id}`}>+ Tâche</Link>
        <Link href={`/appointments?lead=${lead.id}`}>+ Rendez-vous</Link>
        <Link href={`/inquiries?lead=${lead.id}`}>+ Demande</Link>
      </div>

      <section style={section}>
        <h2 style={{ fontSize: 18 }}>
          Fil d’activité{' '}
          <span style={{ fontWeight: 400, color: '#888', fontSize: 14 }}>
            ({tasks.length} tâche{tasks.length > 1 ? 's' : ''} · {appointments.length} RDV · {inquiries.length} demande
            {inquiries.length > 1 ? 's' : ''})
          </span>
        </h2>
        {events.length === 0 ? (
          <p style={{ color: '#888' }}>Aucune activité liée pour l’instant.</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {events.map((e) => {
              const upcoming = !e.done && e.date != null && e.date.getTime() > now;
              return (
                <li key={e.key} style={{ ...li, display: 'flex', gap: 10, alignItems: 'baseline' }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: e.done ? '#bbb' : e.color,
                      flex: '0 0 auto',
                      marginTop: 6,
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div>
                      <span style={{ color: e.done ? '#999' : e.color, fontWeight: 600, fontSize: 13 }}>{e.label}</span>
                      {' · '}
                      <Link href={e.href} style={e.done ? { textDecoration: 'line-through', color: '#999' } : undefined}>
                        {e.title}
                      </Link>
                      {e.done ? (
                        <span style={{ marginLeft: 6, fontSize: 12, color: '#1a7f37' }}>✓ clôturé</span>
                      ) : upcoming ? (
                        <span style={{ marginLeft: 6, fontSize: 12, color: '#b7791f' }}>à venir</span>
                      ) : null}
                    </div>
                    <div style={{ color: '#888', fontSize: 13 }}>{e.dateLabel}</div>
                    {e.detail ? (
                      <div style={{ marginTop: 2, whiteSpace: 'pre-wrap' }}>
                        {e.detail.length > 160 ? `${e.detail.slice(0, 160)}…` : e.detail}
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
