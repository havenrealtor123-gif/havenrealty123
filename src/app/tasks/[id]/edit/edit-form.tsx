'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { Ico } from '../../../../lib/ui/icons';
import { updateTask, type TaskState } from '../../actions';
import { PRIORITIES } from '../../constants';
import type { LeadOption } from '../../task-form';
import type { AssigneeOption } from '../../../../lib/assignees';

const initial: TaskState = {};

export type TaskValues = {
  id: string;
  title: string;
  due: string | null;
  priority: string;
  lead_id: string | null;
  assigned_to: string | null;
  done: boolean;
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
    <form action={action} className="stack">
      <input type="hidden" name="id" value={task.id} />
      {/* Without it, saving a finished task would reopen it. */}
      <input type="hidden" name="status" value={task.done ? 'Terminé' : 'À faire'} />
      <div className="form-grid">
        <div className="form-field full">
          <label htmlFor="te-title">Titre *</label>
          <input id="te-title" name="title" required defaultValue={task.title} />
        </div>
        <div className="form-field">
          <label htmlFor="te-due">Échéance</label>
          <input id="te-due" name="due" type="date" defaultValue={task.due ?? ''} />
        </div>
        <div className="form-field">
          <label htmlFor="te-priority">Priorité</label>
          <select id="te-priority" name="priority" defaultValue={task.priority}>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="te-lead">Lead</label>
          <select id="te-lead" name="lead_id" defaultValue={task.lead_id ?? ''}>
            <option value="">— Aucun —</option>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="te-assigned">Assigné à</label>
          <select id="te-assigned" name="assigned_to" defaultValue={task.assigned_to ?? ''}>
            <option value="">— Non assigné —</option>
            {assignees.map((a) => (
              <option key={a.user_id} value={a.user_id}>
                {a.email}
              </option>
            ))}
          </select>
        </div>
      </div>

      {state.error ? <p className="form-msg error" role="alert">{state.error}</p> : null}

      <div className="inline">
        <button type="submit" className="btn primary" disabled={pending}>
          <Ico name="check" />
          {pending ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <Link className="btn" href="/tasks">
          Annuler
        </Link>
      </div>
    </form>
  );
}
