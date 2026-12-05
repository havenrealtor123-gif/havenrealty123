'use client';

import { useActionState } from 'react';
import { addMember, type MemberState } from './members-actions';

const initial: MemberState = {};
const input: React.CSSProperties = { padding: 8 };

export function AddMemberForm({ tenantId }: { tenantId: string }) {
  const [state, action, pending] = useActionState(addMember, initial);

  return (
    <form action={action} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <input type="hidden" name="tenantId" value={tenantId} />
      <input name="email" type="email" required placeholder="email@exemple.com" style={{ ...input, minWidth: 220 }} />
      <select name="role" defaultValue="editor" style={input}>
        <option value="editor">Éditeur</option>
        <option value="viewer">Lecteur</option>
      </select>
      <button type="submit" disabled={pending} style={{ padding: '8px 12px' }}>
        {pending ? 'Ajout…' : 'Ajouter'}
      </button>
      {state.error && <span style={{ color: '#c0262d' }}>{state.error}</span>}
      {state.message && <span style={{ color: '#1a7f37' }}>{state.message}</span>}
    </form>
  );
}
