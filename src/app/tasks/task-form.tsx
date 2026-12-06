'use client';

import { useActionState } from 'react';
import { Ico } from '../../lib/ui/icons';
import { addTask, type TaskState } from './actions';
import { PRIORITIES } from './constants';
import type { AssigneeOption } from '../../lib/assignees';

const initial: TaskState = {};

export type LeadOption = { id: string; name: string };

export function TaskForm({
  leads,
  assignees,
  defaultLeadId = '',
}: {
  leads: LeadOption[];
  assignees: AssigneeOption[];
  defaultLeadId?: string;
}) {
  const [state, action, pending] = useActionState(addTask, initial);

  return (
    <form action={action} className="stack">
      <div className="form-grid">
        <div className="form-field full">
          <label htmlFor="tf-title">Titre *</label>
          <input id="tf-title" name="title" required />
        </div>
        <div className="form-field">
          <label htmlFor="tf-due">Échéance</label>
          <input id="tf-due" name="due" type="date" />
        </div>
        <div className="form-field">
          <label htmlFor="tf-priority">Priorité</label>
          <select id="tf-priority" name="priority" defaultValue="Moyenne">
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="tf-lead">Lead</label>
          <select id="tf-lead" name="lead_id" defaultValue={defaultLeadId}>
            <option value="">— Aucun —</option>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="tf-assigned">Assigné à</label>
          <select id="tf-assigned" name="assigned_to" defaultValue="">
            <option value="">— Non assigné —</option>
            {assignees.map((a) => (
              <option key={a.user_id} value={a.user_id}>
                {a.email}
              </option>
            ))}
          </select>
        </div>
      </div>

      {state.error ? <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p> : null}
      {state.message ? <p style={{ color: '#1a7f37', margin: 0 }}>{state.message}</p> : null}

      <div>
        <button type="submit" className="btn primary" disabled={pending}>
          <Ico name="check" />
          {pending ? 'Ajout…' : 'Créer la tâche'}
        </button>
      </div>
    </form>
  );
}
