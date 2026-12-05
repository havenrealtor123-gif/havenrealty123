import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { Nav } from '../../components/nav';
import { deleteTask } from './actions';
import { TaskForm, type LeadOption } from './task-form';
import { getAssignees } from '../../lib/assignees';

export const metadata: Metadata = { title: 'Tâches — Haven' };

type Row = { id: string; title: string; due: string | null; lead_id: string | null; assigned_to: string | null };

export default async function TasksPage({ searchParams }: PageProps<'/tasks'>) {
  const { lead: leadParam, q: qParam, due: dueParam } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect('/auth/login');
  }

  const today = new Date().toISOString().slice(0, 10);
  const q = (Array.isArray(qParam) ? qParam[0] : qParam ?? '').trim();
  const due = Array.isArray(dueParam) ? dueParam[0] : dueParam ?? '';
  const safeQ = q.replace(/[,()%*\\]/g, '').trim();
  const dueFilters = ['overdue', 'upcoming', 'none'];
  const filtered = safeQ !== '' || dueFilters.includes(due);

  // RLS restricts both queries to the current user's tenant.
  let query = supabase
    .from('tasks')
    .select('id, title, due, lead_id, assigned_to')
    .order('due', { ascending: true, nullsFirst: false });
  if (safeQ) query = query.ilike('title', `%${safeQ}%`);
  if (due === 'overdue') query = query.lt('due', today);
  else if (due === 'upcoming') query = query.gte('due', today);
  else if (due === 'none') query = query.is('due', null);
  const { data: taskData } = await query;
  const tasks = (taskData ?? []) as Row[];

  const { data: leadData } = await supabase.from('leads').select('id, name').order('name');
  const leads = (leadData ?? []) as LeadOption[];
  const leadName = new Map(leads.map((l) => [l.id, l.name]));

  const assignees = await getAssignees();
  const assigneeEmail = new Map(assignees.map((a) => [a.user_id, a.email]));

  // Prefill the lead when arriving from a lead's page (?lead=...), only if it
  // belongs to the tenant.
  const wanted = Array.isArray(leadParam) ? leadParam[0] : leadParam;
  const defaultLeadId = wanted && leadName.has(wanted) ? wanted : '';

  const cell: React.CSSProperties = { padding: '6px 10px', borderBottom: '1px solid #eee', textAlign: 'left' };
  const btn: React.CSSProperties = { padding: '4px 8px', cursor: 'pointer', color: '#c0262d' };
  const control: React.CSSProperties = { padding: 8 };

  return (
    <main style={{ maxWidth: 720, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <h1 style={{ marginTop: 0 }}>Tâches</h1>

      <form method="get" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
        <input name="q" defaultValue={q} placeholder="Titre…" style={control} />
        <select name="due" defaultValue={due} style={control}>
          <option value="">Toutes les échéances</option>
          <option value="overdue">En retard</option>
          <option value="upcoming">À venir</option>
          <option value="none">Sans échéance</option>
        </select>
        <button type="submit" style={{ padding: '8px 12px' }}>
          Filtrer
        </button>
        {filtered ? <Link href="/tasks">Réinitialiser</Link> : null}
      </form>

      {tasks.length === 0 ? (
        <p>{filtered ? 'Aucune tâche ne correspond au filtre.' : 'Aucune tâche pour l’instant. Ajoute la première ci-dessous.'}</p>
      ) : (
        <table style={{ borderCollapse: 'collapse', width: '100%', marginBottom: 24 }}>
          <thead>
            <tr>
              <th style={cell}>Titre</th>
              <th style={cell}>Échéance</th>
              <th style={cell}>Lead</th>
              <th style={cell}>Assigné</th>
              <th style={cell}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((t) => {
              const overdue = t.due != null && t.due < today;
              return (
                <tr key={t.id}>
                  <td style={cell}>{t.title}</td>
                  <td style={{ ...cell, color: overdue ? '#c0262d' : undefined }}>
                    {t.due ? new Date(t.due).toLocaleDateString('fr-FR') : '—'}
                    {overdue ? ' (en retard)' : ''}
                  </td>
                  <td style={cell}>{t.lead_id ? leadName.get(t.lead_id) ?? '—' : '—'}</td>
                  <td style={cell}>{t.assigned_to ? assigneeEmail.get(t.assigned_to) ?? '—' : '—'}</td>
                  <td style={cell}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <Link href={`/tasks/${t.id}/edit`} style={{ padding: '4px 8px' }}>
                        Modifier
                      </Link>
                      <form action={deleteTask}>
                        <input type="hidden" name="id" value={t.id} />
                        <button type="submit" style={btn}>
                          Supprimer
                        </button>
                      </form>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <h2 style={{ fontSize: 18 }}>Ajouter une tâche</h2>
      <TaskForm leads={leads} assignees={assignees} defaultLeadId={defaultLeadId} />
    </main>
  );
}
