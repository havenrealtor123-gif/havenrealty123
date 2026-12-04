'use client';

import { useActionState } from 'react';
import { signup, type AuthState } from '../actions';

const initial: AuthState = {};

export function SignUpForm() {
  const [state, action, pending] = useActionState(signup, initial);

  return (
    <form action={action} style={{ display: 'grid', gap: 12 }}>
      <label style={{ display: 'grid', gap: 4 }}>
        <span>Email</span>
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          style={{ padding: 8 }}
        />
      </label>
      <label style={{ display: 'grid', gap: 4 }}>
        <span>Mot de passe</span>
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={6}
          required
          style={{ padding: 8 }}
        />
      </label>

      {state.error && <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p>}
      {state.message && <p style={{ color: '#1a7f37', margin: 0 }}>{state.message}</p>}

      <button type="submit" disabled={pending} style={{ padding: 10 }}>
        {pending ? 'Création…' : 'Créer mon compte'}
      </button>
    </form>
  );
}
