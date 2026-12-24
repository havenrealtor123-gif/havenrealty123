import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, StatusBadge, Empty, ErrorState, StatCard } from '../../lib/ui/primitives';
import { ConfirmForm } from '../../components/form-controls';
import { RefreshButton } from '../../components/refresh-button';
import { Ico } from '../../lib/ui/icons';
import { dateFmt, todayKey } from '../../lib/ui/format';
import { deleteTask } from './actions';
import { TaskCheck } from './task-check';
import { TasksToolbar } from './tasks-toolbar';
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
  const { data: taskData, error: failure } = await query;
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

  const cards = [
    { label: 'À faire', value: openCount, sub: 'Tâches ouvertes', href: '/tasks?status=open', icon: 'tasks', tone: '', current: status === 'open' && due === '' },
    // Same rule as the figure: late and still to do.
    { label: 'En retard', value: overdueCount, sub: 'Échéance dépassée', href: '/tasks?due=overdue&status=open', icon: 'clock', tone: 'red', current: status === 'open' && due === 'overdue' },
    { label: 'Terminées', value: doneCount, sub: 'Tâches clôturées', href: '/tasks?status=done', icon: 'check', tone: 'gold', current: status === 'done' },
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

      <div className="grid stat-cards">
        {cards.map((c) => (
          <StatCard {...c} key={c.label} />
        ))}
      </div>

      <section className="card pad task-progress">
        <strong>Progression globale</strong>
        <div className="progress" role="progressbar" aria-label="Tâches terminées" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <i style={{ width: `${pct}%` }} />
        </div>
        <span className="small muted">
          {doneCount} / {all.length} terminées
        </span>
      </section>

      <section className="card">
        <TasksToolbar
          q={q}
          due={dueFilters.includes(due) ? due : ''}
          assignee={validAssignee ? assignee : ''}
          status={statusFilter ? status : ''}
          filtered={filtered}
          assignees={assignees}
          userId={user.id}
          links={[
            { label: 'Toutes', status: '', href: statusHref('') },
            { label: 'À faire', status: 'open', href: statusHref('open') },
            { label: 'Terminées', status: 'done', href: statusHref('done') },
          ]}
        />

        {failure ? (
          <ErrorState action={<RefreshButton />}>Vos tâches n’ont pas pu être chargées. Réessayez.</ErrorState>
        ) : tasks.length === 0 ? (
          <Empty
            action={
              <Link className={`btn ${filtered ? '' : 'primary'}`} href={filtered ? '/tasks' : '/tasks/new'}>
                {filtered ? 'Effacer les filtres' : 'Nouvelle tâche'}
              </Link>
            }
          >
            {filtered ? 'Aucune tâche ne correspond à ces filtres.' : 'Aucune tâche pour l’instant. Ajoutez la première.'}
          </Empty>
        ) : (
          <div className="table-wrap">
            <table className="rows task-rows">
              <thead>
                <tr>
                  {['', 'Tâche', 'Prospect', 'Échéance', 'Priorité', 'Assigné', 'Statut', 'Actions'].map((h, i) => (
                    <th key={i}>{h || <span className="sr-only">Terminer</span>}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => {
                  const overdue = !t.done && t.due != null && t.due < today;
                  return (
                    <tr key={t.id}>
                      <td className="cell-check">
                        <TaskCheck id={t.id} done={t.done} label={`Terminer ${t.title}`} />
                      </td>
                      <td className="cell-main">
                        <strong className={t.done ? 'done' : ''}>{t.title}</strong>
                      </td>
                      <td data-label="Prospect">
                        {t.lead_id ? (
                          <Link className="text-link" href={`/leads/${t.lead_id}`}>
                            {leadName.get(t.lead_id) ?? '—'}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td data-label="Échéance" className={overdue ? 'late' : undefined}>
                        {dateFmt(t.due)}
                        {overdue ? <span className="tiny">En retard</span> : null}
                      </td>
                      <td data-label="Priorité">
                        <StatusBadge value={t.priority} />
                      </td>
                      <td data-label="Assigné" className="cell-contact">{t.assigned_to ? assigneeEmail.get(t.assigned_to) ?? '—' : '—'}</td>
                      <td data-label="Statut">
                        <StatusBadge value={t.done ? 'Terminée' : 'À faire'} />
                      </td>
                      <td className="cell-go">
                        <div className="inline">
                          <Link className="btn" href={`/tasks/${t.id}/edit`} aria-label={`Modifier ${t.title}`}>
                            <Ico name="edit" sm />
                            Modifier
                          </Link>
                          <ConfirmForm
                            action={deleteTask}
                            fields={{ id: t.id }}
                            title="Supprimer cette tâche ?"
                            text={`« ${t.title} » sera supprimée définitivement.`}
                            confirmLabel="Supprimer la tâche"
                            className="icon-btn danger"
                            ariaLabel={`Supprimer ${t.title}`}
                          />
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
