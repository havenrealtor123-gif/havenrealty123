'use client';

import { useActionState } from 'react';
import { Ico } from '../../../lib/ui/icons';
import { login, type AuthState } from '../actions';

const initial: AuthState = {};

export function LoginForm() {
  const [state, action, pending] = useActionState(login, initial);

  return (
    <form action={action} className="stack">
      <div className="form-field">
        <label htmlFor="login-email">Adresse email</label>
        <input id="login-email" name="email" type="email" autoComplete="username" required />
      </div>
      <div className="form-field">
        <label htmlFor="login-password">Mot de passe</label>
        <input id="login-password" name="password" type="password" autoComplete="current-password" required />
      </div>

      {state.error ? (
        <p className="v2-form-error" role="alert" style={{ color: '#c0262d', margin: 0 }}>
          {state.error}
        </p>
      ) : null}

      <button type="submit" className="btn primary block" disabled={pending}>
        <Ico name="lock" />
        {pending ? 'Connexion…' : 'Se connecter'}
      </button>
    </form>
  );
}
