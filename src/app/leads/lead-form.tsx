'use client';

import { useActionState } from 'react';
import { addLead, type LeadState } from './actions';

const initial: LeadState = {};
const field: React.CSSProperties = { display: 'grid', gap: 4 };
const input: React.CSSProperties = { padding: 8 };

export function LeadForm() {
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

      {state.error && <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p>}
      {state.message && <p style={{ color: '#1a7f37', margin: 0 }}>{state.message}</p>}

      <button type="submit" disabled={pending} style={{ padding: 10 }}>
        {pending ? 'Ajout…' : 'Ajouter le lead'}
      </button>
    </form>
  );
}
