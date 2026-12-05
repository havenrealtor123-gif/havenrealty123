'use client';

import { useActionState } from 'react';
import { addLead, type LeadState } from './actions';
import { STAGES } from './constants';
import type { AssigneeOption } from '../../lib/assignees';

const initial: LeadState = {};
const field: React.CSSProperties = { display: 'grid', gap: 4 };
const input: React.CSSProperties = { padding: 8 };

export function LeadForm({ assignees }: { assignees: AssigneeOption[] }) {
  const [state, action, pending] = useActionState(addLead, initial);

  return (
    <form action={action} style={{ display: 'grid', gap: 12, maxWidth: 420 }}>
      <label style={field}>
        <span>Nom</span>
        <input name="name" required style={input} />
      </label>
      <label style={field}>
        <span>Email</span>
        <input name="email" type="email" required style={input} />
      </label>
      <label style={field}>
        <span>Téléphone (optionnel)</span>
        <input name="phone" type="tel" style={input} />
      </label>
      <label style={field}>
        <span>Étape</span>
        <select name="stage" defaultValue="Nouveau" style={input}>
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label style={field}>
        <span>Assigné à — optionnel</span>
        <select name="assigned_to" defaultValue="" style={input}>
          <option value="">— Non assigné —</option>
          {assignees.map((a) => (
            <option key={a.user_id} value={a.user_id}>
              {a.email}
            </option>
          ))}
        </select>
      </label>
      <label style={field}>
        <span>Source — optionnel</span>
        <input name="source" placeholder="Site web, recommandation…" style={input} />
      </label>
      <label style={field}>
        <span>Notes — optionnel</span>
        <textarea name="notes" rows={4} style={input} />
      </label>

      {state.error && <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p>}
      {state.message && <p style={{ color: '#1a7f37', margin: 0 }}>{state.message}</p>}

      <button type="submit" disabled={pending} style={{ padding: 10 }}>
        {pending ? 'Ajout…' : 'Ajouter le lead'}
      </button>
    </form>
  );
}
