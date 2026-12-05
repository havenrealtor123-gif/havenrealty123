'use client';

import { useActionState } from 'react';
import { Ico } from '../../../lib/ui/icons';
import { signup, type AuthState } from '../actions';

const initial: AuthState = {};

export function SignUpForm() {
  const [state, action, pending] = useActionState(signup, initial);

  return (
    <form action={action} className="stack">
      <div className="form-field">
        <label htmlFor="su-email">Adresse email</label>
        <input id="su-email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="form-field">
        <label htmlFor="su-password">Mot de passe</label>
        <input id="su-password" name="password" type="password" autoComplete="new-password" minLength={6} required />
      </div>

      {state.error ? (
        <p role="alert" style={{ color: '#c0262d', margin: 0 }}>
          {state.error}
        </p>
      ) : null}
      {state.message ? <p style={{ color: '#1a7f37', margin: 0 }}>{state.message}</p> : null}

      <button type="submit" className="btn primary block" disabled={pending}>
        <Ico name="check" />
        {pending ? 'Création…' : 'Créer mon compte'}
      </button>
    </form>
  );
}
