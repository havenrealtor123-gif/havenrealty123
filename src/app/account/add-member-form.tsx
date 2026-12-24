'use client';

import { useActionState } from 'react';
import { SubmitButton } from '../../components/form-controls';
import { addMember, type MemberState } from './members-actions';

const initial: MemberState = {};

export function AddMemberForm({ tenantId }: { tenantId: string }) {
  const [state, action] = useActionState(addMember, initial);

  return (
    <form action={action} className="stack">
      <input type="hidden" name="tenantId" value={tenantId} />
      <div className="member-add">
        <div className="form-field">
          <label htmlFor="member-email">E-mail du collaborateur</label>
          <input id="member-email" name="email" type="email" required placeholder="email@exemple.com" />
        </div>
        <div className="form-field">
          <label htmlFor="member-role">Rôle</label>
          <select id="member-role" name="role" defaultValue="editor">
            <option value="editor">Éditeur</option>
            <option value="viewer">Lecteur</option>
          </select>
        </div>
      </div>
      <SubmitButton icon="plus" className="btn block" pendingLabel="Ajout…">Ajouter le collaborateur</SubmitButton>
      {state.error ? <p className="form-msg error" role="alert">{state.error}</p> : null}
      {state.message ? <p className="form-msg ok" role="status">{state.message}</p> : null}
    </form>
  );
}
