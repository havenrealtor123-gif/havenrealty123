import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../lib/supabase/server';
import { AppShell } from '../../../components/app-shell';
import { getShellData } from '../../../lib/ui/shell-data';
import { PageHead, Card, Avatar, StatusBadge, Empty } from '../../../lib/ui/primitives';
import { Ico } from '../../../lib/ui/icons';
import { dateFmt, todayKey } from '../../../lib/ui/format';
import { getAssignees } from '../../../lib/assignees';
import { deleteLead } from '../actions';
import { StageMove } from '../../pipeline/stage-move';
import { ScheduleLeadEvent } from './schedule-lead-event';

export const metadata: Metadata = { title: 'Fiche lead — Haven' };

type Lead = {
  id: string;
  name: string;
  email: string;
  phone: string;
  stage: string;
  temperature: string;
  source: string;
  notes: string;
  assigned_to: string | null;
};

/** A short next-action suggestion based on the lead's pipeline stage. */
function recommend(stage: string): string {
  switch (stage) {
    case 'Gagné':
      return 'Affaire conclue — demandez un avis client et proposez un suivi après-vente.';
    case 'Perdu':
      return 'Prospect perdu — archivez le dossier ou planifiez une relance à long terme.';
    case 'Négociation':
      return 'Confirmez les conditions et organisez un point pour avancer vers la signature.';
    case 'Visite':
      return 'Confirmez la visite et préparez des biens comparables.';
    case 'Qualifié':
      return 'Envoyez une sélection personnalisée et proposez une visite.';
    case 'Contacté':
      return 'Confirmez ses critères et son budget, puis qualifiez le projet.';
    default:
      return 'Appelez ce prospect rapidement pour qualifier son projet.';
  }
}

export default async function LeadDetailPage({ params }: PageProps<'/leads/[id]'>) {
  const { id } = await params;

  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  const supabase = await createClient();

  const { data: leadData } = await supabase
    .from('leads')
    .select('id, name, email, phone, stage, temperature, source, notes, assigned_to')
    .eq('id', id)
    .maybeSingle();
  if (!leadData) notFound();
  const lead = leadData as Lead;

  const assignees = await getAssignees();
  const assigneeEmail = lead.assigned_to ? assignees.find((a) => a.user_id === lead.assigned_to)?.email ?? null : null;

  const [tasksRes, apptRes, inqRes, leadsRes] = await Promise.all([
    supabase.from('tasks').select('id, title, due, done').eq('lead_id', id).order('due', { ascending: true, nullsFirst: false }),
    supabase.from('appointments').select('id, title, starts_at, done').eq('lead_id', id).order('starts_at', { ascending: true }),
    supabase.from('inquiries').select('id, kind, message, created_at').eq('lead_id', id).order('created_at', { ascending: false }),
    supabase.from('leads').select('id, name').order('name'),
  ]);
  const allLeads = (leadsRes.data ?? []) as { id: string; name: string }[];
  const tasks = (tasksRes.data ?? []) as { id: string; title: string; due: string | null; done: boolean }[];
  const appointments = (apptRes.data ?? []) as { id: string; title: string; starts_at: string; done: boolean }[];
  const inquiries = (inqRes.data ?? []) as { id: string; kind: string; message: string; created_at: string }[];

  type Event = {
    key: string;
    date: Date | null;
    color: string;
    label: string;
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
      color: '#2563eb',
      label: 'Tâche',
      href: `/tasks/${t.id}/edit`,
      title: t.title,
      dateLabel: t.due ? `échéance ${dateFmt(t.due, { day: 'numeric', month: 'long' })}` : 'sans échéance',
      done: t.done,
    })),
    ...appointments.map((a) => ({
      key: `a-${a.id}`,
      date: new Date(a.starts_at),
      color: '#7c3aed',
      label: 'RDV',
      href: `/appointments/${a.id}/edit`,
      title: a.title,
      dateLabel: new Date(a.starts_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }),
      done: a.done,
    })),
    ...inquiries.map((i) => ({
      key: `i-${i.id}`,
      date: new Date(i.created_at),
      color: '#059669',
      label: 'Demande',
      href: `/inquiries/${i.id}/edit`,
      title: i.kind,
      dateLabel: dateFmt(i.created_at, { day: 'numeric', month: 'long' }),
      detail: i.message,
    })),
  ];
  events.sort((x, y) => (y.date?.getTime() ?? -Infinity) - (x.date?.getTime() ?? -Infinity));
  const now = Date.now();

  return (
    <AppShell active="leads" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title={lead.name}
        desc={`Fiche prospect${lead.source ? ` · ${lead.source}` : ''}`}
        actions={
          <>
            <Link className="btn" href="/leads">
              <Ico name="left" />
              Retour
            </Link>
            <Link className="btn" href={`/leads/${lead.id}/edit`}>
              <Ico name="edit" />
              Modifier
            </Link>
            <Link className="btn primary" href={`/assistant?lead=${lead.id}`}>
              <Ico name="spark" />
              Analyser avec l’IA
            </Link>
          </>
        }
      />

      <div className="grid two">
        <div className="stack">
          <section className="card pad">
            <div className="profile-top">
              <Avatar name={lead.name} big />
              <div className="grow">
                <h2>{lead.name}</h2>
                <div className="inline" style={{ marginTop: 6 }}>
                  <StatusBadge value={lead.temperature} />
                  <StatusBadge value={lead.stage} />
                  {assigneeEmail ? <span className="small muted">Assigné à {assigneeEmail}</span> : null}
                </div>
              </div>
            </div>
            <hr className="divider" />
            <dl className="facts">
              <div>
                <dt>Email</dt>
                <dd>
                  <a href={`mailto:${lead.email}`}>{lead.email}</a>
                </dd>
              </div>
              <div>
                <dt>Téléphone</dt>
                <dd>{lead.phone || '—'}</dd>
              </div>
              <div>
                <dt>Source</dt>
                <dd>{lead.source || '—'}</dd>
              </div>
              <div>
                <dt>Assigné à</dt>
                <dd>{assigneeEmail ?? '—'}</dd>
              </div>
            </dl>
            <div className="inline" style={{ marginTop: 14, flexWrap: 'wrap' }}>
              <Link className="btn" href={`/tasks/new?lead=${lead.id}`}>
                <Ico name="tasks" />
                Tâche
              </Link>
              <ScheduleLeadEvent leads={allLeads} leadId={lead.id} leadName={lead.name} defaultDate={todayKey()} />
              <Link className="btn" href={`/inquiries?lead=${lead.id}`}>
                <Ico name="mail" />
                Demande
              </Link>
            </div>
          </section>

          {lead.notes ? (
            <Card title="Notes">
              <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{lead.notes}</p>
            </Card>
          ) : null}

          <Card
            title="Fil d’activité"
            sub={`${tasks.length} tâche(s) · ${appointments.length} RDV · ${inquiries.length} demande(s)`}
          >
            {events.length === 0 ? (
              <Empty>Aucune activité liée pour l’instant.</Empty>
            ) : (
              events.map((e) => {
                const upcoming = !e.done && e.date != null && e.date.getTime() > now;
                return (
                  <div className="list-row" key={e.key} style={{ alignItems: 'baseline' }}>
                    <span
                      aria-hidden="true"
                      style={{ width: 8, height: 8, borderRadius: '50%', background: e.done ? '#bbb' : e.color, flex: '0 0 auto', marginTop: 6 }}
                    />
                    <div className="grow">
                      <div>
                        <span style={{ color: e.done ? '#999' : e.color, fontWeight: 600, fontSize: 13 }}>{e.label}</span>
                        {' · '}
                        <Link href={e.href} style={e.done ? { textDecoration: 'line-through', color: '#999' } : undefined}>
                          {e.title}
                        </Link>
                        {e.done ? (
                          <span style={{ marginLeft: 6, fontSize: 12, color: '#1a7f37' }}>✓ clôturé</span>
                        ) : upcoming ? (
                          <span className="badge amber" style={{ marginLeft: 6 }}>
                            à venir
                          </span>
                        ) : null}
                      </div>
                      <div className="small muted">{e.dateLabel}</div>
                      {e.detail ? (
                        <div style={{ marginTop: 2, whiteSpace: 'pre-wrap' }}>
                          {e.detail.length > 160 ? `${e.detail.slice(0, 160)}…` : e.detail}
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
          </Card>
        </div>

        <div className="stack" style={{ alignContent: 'start' }}>
          <Card title="Suivi commercial">
            <div className="form-field">
              <label>Étape du pipeline</label>
              <StageMove id={lead.id} stage={lead.stage} name={lead.name} />
            </div>
            <div className="notice" style={{ marginTop: 14 }}>
              <Ico name="spark" sm /> {recommend(lead.stage)}
            </div>
            <div style={{ marginTop: 12 }}>
              <Link className="btn block" href={`/assistant?lead=${lead.id}`}>
                <Ico name="spark" />
                Analyser avec Haven AI
              </Link>
            </div>
          </Card>

          <Card
            title="Tâches"
            action={
              <Link className="btn ghost" href={`/tasks/new?lead=${lead.id}`}>
                <Ico name="plus" />
                Ajouter
              </Link>
            }
          >
            {tasks.length === 0 ? (
              <Empty>Aucune tâche liée.</Empty>
            ) : (
              tasks.map((t) => (
                <div className="list-row" key={t.id}>
                  <div className="grow">
                    <Link href={`/tasks/${t.id}/edit`} className={`strong ${t.done ? 'done' : ''}`}>
                      {t.title}
                    </Link>
                    <div className="small muted">{t.due ? dateFmt(t.due) : 'sans échéance'}</div>
                  </div>
                  <StatusBadge value={t.done ? 'Terminée' : 'À faire'} />
                </div>
              ))
            )}
          </Card>

          <form action={deleteLead}>
            <input type="hidden" name="id" value={lead.id} />
            <button type="submit" className="btn danger block">
              <Ico name="trash" />
              Supprimer le prospect
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
