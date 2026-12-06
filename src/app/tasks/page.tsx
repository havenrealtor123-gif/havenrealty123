import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, StatusBadge, Empty } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { dateFmt, todayKey } from '../../lib/ui/format';
import { deleteTask } from './actions';
import { TaskCheck } from './task-check';
import { getAssignees } from '../../lib/assignees';

export const metadata: Metadata = { title: 'Tâches — Haven' };

type Row = {
  id: string;
  title: string;
  due: string | null;
  priority: string;
  lead_id: string | null;
  assigned_to: string | null;
  done: boolean;
};

export default async function TasksPage({ searchParams }: PageProps<'/tasks'>) {
  const sp = await searchParams;
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  const user = shell.user;

  const supabase = await createClient();
  const today = todayKey();
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v ?? '').trim();
  const q = one(sp.q);
  const due = one(sp.due);
  const assignee = one(sp.assignee);
  const status = one(sp.status);
  const safeQ = q.replace(/[,()%*\\]/g, '').trim();
  const dueFilters = ['overdue', 'upcoming', 'none'];

  const assignees = await getAssignees();
  const assigneeEmail = new Map(assignees.map((a) => [a.user_id, a.email]));
  const assigneeIds = new Set(assignees.map((a) => a.user_id));
  const validAssignee = assignee === 'me' || assignee === 'none' || assigneeIds.has(assignee);
  const statusFilter = status === 'open' || status === 'done';
  const filtered = safeQ !== '' || dueFilters.includes(due) || (assignee !== '' && validAssignee) || statusFilter;

  // RLS scopes everything to the current tenant.
  let query = supabase
    .from('tasks')
    .select('id, title, due, priority, lead_id, assigned_to, done')
    .order('done', { ascending: true })
    .order('due', { ascending: true, nullsFirst: false });
  if (safeQ) query = query.ilike('title', `%${safeQ}%`);
  if (due === 'overdue') query = query.lt('due', today);
  else if (due === 'upcoming') query = query.gte('due', today);
  else if (due === 'none') query = query.is('due', null);
  if (assignee === 'me') query = query.eq('assigned_to', user.id);
  else if (assignee === 'none') query = query.is('assigned_to', null);
  else if (assigneeIds.has(assignee)) query = query.eq('assigned_to', assignee);
  if (status === 'open') query = query.eq('done', false);
  else if (status === 'done') query = query.eq('done', true);
  const { data: taskData } = await query;
  const tasks = (taskData ?? []) as Row[];

  const { data: leadData } = await supabase.from('leads').select('id, name').order('name');
  const leads = (leadData ?? []) as { id: string; name: string }[];
  const leadName = new Map(leads.map((l) => [l.id, l.name]));

  // Tallies across all tasks for the summary cards + progress bar.
  const { data: allRows } = await supabase.from('tasks').select('due, done');
  const all = (allRows ?? []) as { due: string | null; done: boolean }[];
  const openCount = all.filter((t) => !t.done).length;
  const overdueCount = all.filter((t) => !t.done && t.due != null && t.due < today).length;
  const doneCount = all.filter((t) => t.done).length;
  const pct = all.length ? Math.round((doneCount / all.length) * 100) : 0;

  const cards: { label: string; value: number; sub: string; href: string; badge: string }[] = [
    { label: 'À faire', value: openCount, sub: 'Tâches ouvertes', href: '/tasks?status=open', badge: 'À faire' },
    { label: 'En retard', value: overdueCount, sub: 'Échéance dépassée', href: '/tasks?due=overdue', badge: 'Haute' },
    { label: 'Terminées', value: doneCount, sub: 'Tâches clôturées', href: '/tasks?status=done', badge: 'Terminé' },
  ];

  // Preserve search/due/assignee when switching the status segment.
  const segParams = new URLSearchParams();
  if (q) segParams.set('q', q);
  if (dueFilters.includes(due)) segParams.set('due', due);
  if (assignee !== '' && validAssignee) segParams.set('assignee', assignee);
  const statusHref = (s: string) => {
    const u = new URLSearchParams(segParams);
    if (s) u.set('status', s);
    const str = u.toString();
    return str ? `/tasks?${str}` : '/tasks';
  };

  return (
    <AppShell active="tasks" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Tâches"
        desc="Gardez le contrôle sur vos relances et vos priorités."
        actions={
          <Link className="btn primary" href="/tasks/new">
            <Ico name="plus" />
            Nouvelle tâche
          </Link>
        }
      />

      <div className="grid three" style={{ marginBottom: 18 }}>
        {cards.map((c) => (
          <Link className="card pad" href={c.href} key={c.label} style={{ color: 'var(--text)' }}>
            <StatusBadge value={c.badge} />
            <div style={{ fontSize: 26, fontWeight: 720, margin: '8px 0' }}>{c.value}</div>
            <div className="small muted">{c.sub}</div>
          </Link>
        ))}
      </div>

      <section className="card pad" style={{ marginBottom: 18 }}>
        <div className="inline" style={{ justifyContent: 'space-between', marginBottom: 9 }}>
          <strong>Progression globale</strong>
          <span className="small muted">
            {doneCount} / {all.length} terminées
          </span>
        </div>
        <div className="progress">
          <i style={{ width: `${pct}%` }} />
        </div>
      </section>

      <section className="card">
        <form method="get" className="toolbar">
          <input type="hidden" name="status" value={statusFilter ? status : ''} />
          <div className="search-box">
            <Ico name="search" sm />
            <input name="q" defaultValue={q} placeholder="Titre…" aria-label="Rechercher une tâche" />
          </div>
          <select name="due" defaultValue={dueFilters.includes(due) ? due : ''} aria-label="Échéance">
            <option value="">Toutes les échéances</option>
            <option value="overdue">En retard</option>
            <option value="upcoming">À venir</option>
            <option value="none">Sans échéance</option>
          </select>
          <select name="assignee" defaultValue={validAssignee ? assignee : ''} aria-label="Agent assigné">
            <option value="">Tous les agents</option>
            <option value="me">Assigné à moi</option>
            <option value="none">Non assigné</option>
            {assignees
              .filter((a) => a.user_id !== user.id)
              .map((a) => (
                <option key={a.user_id} value={a.user_id}>
                  {a.email}
                </option>
              ))}
          </select>
          <button type="submit" className="btn">
            Filtrer
          </button>
          {filtered ? (
            <Link className="btn ghost" href="/tasks">
              <Ico name="x" />
              Effacer
            </Link>
          ) : null}
          <div className="grow" />
          <div className="seg">
            <a className={`btn ${!statusFilter ? 'active' : ''}`} href={statusHref('')}>
              Toutes
            </a>
            <a className={`btn ${status === 'open' ? 'active' : ''}`} href={statusHref('open')}>
              À faire
            </a>
            <a className={`btn ${status === 'done' ? 'active' : ''}`} href={statusHref('done')}>
              Terminées
            </a>
          </div>
        </form>

        {tasks.length === 0 ? (
          <Empty>{filtered ? 'Aucune tâche ne correspond au filtre.' : 'Aucune tâche pour l’instant. Ajoutez la première.'}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {['', 'Tâche', 'Prospect', 'Échéance', 'Priorité', 'Assigné', 'Statut', 'Actions'].map((h, i) => (
                    <th key={i}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => {
                  const overdue = !t.done && t.due != null && t.due < today;
                  return (
                    <tr key={t.id}>
                      <td>
                        <TaskCheck id={t.id} done={t.done} label={`Terminer ${t.title}`} />
                      </td>
                      <td>
                        <strong className={t.done ? 'done' : ''}>{t.title}</strong>
                      </td>
                      <td>
                        {t.lead_id ? (
                          <Link className="text-link" href={`/leads/${t.lead_id}`}>
                            {leadName.get(t.lead_id) ?? '—'}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td style={overdue ? { color: '#c0262d' } : undefined}>
                        {dateFmt(t.due)}
                        {overdue ? ' (en retard)' : ''}
                      </td>
                      <td>
                        <StatusBadge value={t.priority} />
                      </td>
                      <td>{t.assigned_to ? assigneeEmail.get(t.assigned_to) ?? '—' : '—'}</td>
                      <td>
                        <StatusBadge value={t.done ? 'Terminée' : 'À faire'} />
                      </td>
                      <td>
                        <div className="inline">
                          <Link className="btn ghost" href={`/tasks/${t.id}/edit`}>
                            <Ico name="edit" sm />
                            Modifier
                          </Link>
                          <form action={deleteTask}>
                            <input type="hidden" name="id" value={t.id} />
                            <button type="submit" className="btn ghost danger" title="Supprimer" aria-label="Supprimer">
                              <Ico name="trash" sm />
                            </button>
                          </form>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="table-foot">
          <span className="small muted">
            {tasks.length} tâche(s){filtered ? ' · filtré' : ''}
          </span>
        </div>
      </section>
    </AppShell>
  );
}
