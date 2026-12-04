'use client';

import { useActionState } from 'react';
import { login, type AuthState } from '../actions';

const initial: AuthState = {};

export function LoginForm() {
  const [state, action, pending] = useActionState(login, initial);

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
          autoComplete="current-password"
          required
          style={{ padding: 8 }}
        />
      </label>

      {state.error && <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p>}

      <button type="submit" disabled={pending} style={{ padding: 10 }}>
        {pending ? 'Connexion…' : 'Se connecter'}
      </button>
    </form>
  );
}
