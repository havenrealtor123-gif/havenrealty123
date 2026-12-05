'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { updateTask, type TaskState } from '../../actions';
import type { LeadOption } from '../../task-form';
import type { AssigneeOption } from '../../../../lib/assignees';

const initial: TaskState = {};
const field: React.CSSProperties = { display: 'grid', gap: 4 };
const input: React.CSSProperties = { padding: 8 };

export type TaskValues = {
  id: string;
  title: string;
  due: string | null;
  lead_id: string | null;
  assigned_to: string | null;
};

export function TaskEditForm({
  task,
  leads,
  assignees,
}: {
  task: TaskValues;
  leads: LeadOption[];
  assignees: AssigneeOption[];
}) {
  const [state, action, pending] = useActionState(updateTask, initial);

  return (
    <form action={action} style={{ display: 'grid', gap: 12, maxWidth: 420 }}>
      <input type="hidden" name="id" value={task.id} />
      <label style={field}>
        <span>Titre</span>
        <input name="title" required defaultValue={task.title} style={input} />
      </label>
      <label style={field}>
        <span>Échéance — optionnel</span>
        <input name="due" type="date" defaultValue={task.due ?? ''} style={input} />
      </label>
      <label style={field}>
        <span>Lead — optionnel</span>
        <select name="lead_id" defaultValue={task.lead_id ?? ''} style={input}>
          <option value="">— Aucun —</option>
          {leads.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      <label style={field}>
        <span>Assigné à — optionnel</span>
        <select name="assigned_to" defaultValue={task.assigned_to ?? ''} style={input}>
          <option value="">— Non assigné —</option>
          {assignees.map((a) => (
            <option key={a.user_id} value={a.user_id}>
              {a.email}
            </option>
          ))}
        </select>
      </label>

      {state.error && <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p>}

      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <button type="submit" disabled={pending} style={{ padding: 10 }}>
          {pending ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <Link href="/tasks">Annuler</Link>
      </div>
    </form>
  );
}
