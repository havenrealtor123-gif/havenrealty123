'use client';

import { useActionState } from 'react';
import { addTask, type TaskState } from './actions';

const initial: TaskState = {};
const field: React.CSSProperties = { display: 'grid', gap: 4 };
const input: React.CSSProperties = { padding: 8 };

export type LeadOption = { id: string; name: string };

export function TaskForm({ leads, defaultLeadId = '' }: { leads: LeadOption[]; defaultLeadId?: string }) {
  const [state, action, pending] = useActionState(addTask, initial);

  return (
    <form action={action} style={{ display: 'grid', gap: 12, maxWidth: 420 }}>
      <label style={field}>
        <span>Titre</span>
        <input name="title" required style={input} />
      </label>
      <label style={field}>
        <span>Échéance — optionnel</span>
        <input name="due" type="date" style={input} />
      </label>
      <label style={field}>
        <span>Lead — optionnel</span>
        <select name="lead_id" defaultValue={defaultLeadId} style={input}>
          <option value="">— Aucun —</option>
          {leads.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </label>

      {state.error && <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p>}
      {state.message && <p style={{ color: '#1a7f37', margin: 0 }}>{state.message}</p>}

      <button type="submit" disabled={pending} style={{ padding: 10 }}>
        {pending ? 'Ajout…' : 'Ajouter la tâche'}
      </button>
    </form>
  );
}
