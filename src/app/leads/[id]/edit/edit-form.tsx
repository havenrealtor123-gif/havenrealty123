'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { updateLead, type LeadState } from '../../actions';
import { STAGES } from '../../constants';
import type { AssigneeOption } from '../../../../lib/assignees';

const initial: LeadState = {};
const field: React.CSSProperties = { display: 'grid', gap: 4 };
const input: React.CSSProperties = { padding: 8 };

export type LeadValues = {
  id: string;
  name: string;
  email: string;
  phone: string;
  stage: string;
  source: string;
  notes: string;
  assigned_to: string | null;
};

export function LeadEditForm({ lead, assignees }: { lead: LeadValues; assignees: AssigneeOption[] }) {
  const [state, action, pending] = useActionState(updateLead, initial);

  return (
    <form action={action} style={{ display: 'grid', gap: 12, maxWidth: 420 }}>
      <input type="hidden" name="id" value={lead.id} />
      <label style={field}>
        <span>Nom</span>
        <input name="name" required defaultValue={lead.name} style={input} />
      </label>
      <label style={field}>
        <span>Email</span>
        <input name="email" type="email" required defaultValue={lead.email} style={input} />
      </label>
      <label style={field}>
        <span>Téléphone (optionnel)</span>
        <input name="phone" type="tel" defaultValue={lead.phone} style={input} />
      </label>
      <label style={field}>
        <span>Étape</span>
        <select name="stage" defaultValue={lead.stage} style={input}>
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label style={field}>
        <span>Assigné à — optionnel</span>
        <select name="assigned_to" defaultValue={lead.assigned_to ?? ''} style={input}>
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
        <input name="source" defaultValue={lead.source} placeholder="Site web, recommandation…" style={input} />
      </label>
      <label style={field}>
        <span>Notes — optionnel</span>
        <textarea name="notes" rows={4} defaultValue={lead.notes} style={input} />
      </label>

      {state.error && <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p>}

      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <button type="submit" disabled={pending} style={{ padding: 10 }}>
          {pending ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <Link href="/leads">Annuler</Link>
      </div>
    </form>
  );
}
