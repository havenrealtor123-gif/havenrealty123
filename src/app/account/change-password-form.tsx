'use client';

import { useActionState } from 'react';
import { SubmitButton } from '../../components/form-controls';
import { changePassword, type AuthState } from '../auth/actions';

const initial: AuthState = {};

export function ChangePasswordForm() {
  const [state, action] = useActionState(changePassword, initial);

  return (
    <form action={action} className="stack">
      <div className="form-field">
        <label htmlFor="new-password">Nouveau mot de passe</label>
        <input id="new-password" name="password" type="password" required minLength={6} autoComplete="new-password" aria-describedby="password-hint" />
        <span id="password-hint" className="small muted">6 caractères au minimum.</span>
      </div>
      <div className="form-field">
        <label htmlFor="confirm-password">Confirmer le mot de passe</label>
        <input id="confirm-password" name="confirm" type="password" required minLength={6} autoComplete="new-password" />
      </div>
      {state.error ? <p className="form-msg error" role="alert">{state.error}</p> : null}
      {state.message ? <p className="form-msg ok" role="status">{state.message}</p> : null}
      <SubmitButton icon="lock" className="btn block" pendingLabel="Mise à jour…">Changer le mot de passe</SubmitButton>
    </form>
  );
}
