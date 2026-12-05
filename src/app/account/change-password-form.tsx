'use client';

import { useActionState } from 'react';
import { changePassword, type AuthState } from '../auth/actions';

const initial: AuthState = {};
const input: React.CSSProperties = { padding: 8, minWidth: 220 };

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePassword, initial);

  return (
    <form action={action} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <input
        name="password"
        type="password"
        required
        autoComplete="new-password"
        placeholder="Nouveau mot de passe"
        style={input}
      />
      <input
        name="confirm"
        type="password"
        required
        autoComplete="new-password"
        placeholder="Confirmer"
        style={input}
      />
      <button type="submit" disabled={pending} style={{ padding: '8px 12px' }}>
        {pending ? 'Mise à jour…' : 'Changer'}
      </button>
      {state.error && <span style={{ color: '#c0262d' }}>{state.error}</span>}
      {state.message && <span style={{ color: '#1a7f37' }}>{state.message}</span>}
    </form>
  );
}
