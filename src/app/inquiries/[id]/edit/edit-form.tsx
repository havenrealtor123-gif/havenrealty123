'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { updateInquiry, type InquiryState } from '../../actions';
import { KINDS } from '../../constants';
import type { LeadOption, PropertyOption } from '../../inquiry-form';

const initial: InquiryState = {};
const field: React.CSSProperties = { display: 'grid', gap: 4 };
const input: React.CSSProperties = { padding: 8 };

export type InquiryValues = {
  id: string;
  lead_id: string;
  property_id: string | null;
  kind: string;
  message: string;
};

export function InquiryEditForm({
  inquiry,
  leads,
  properties,
}: {
  inquiry: InquiryValues;
  leads: LeadOption[];
  properties: PropertyOption[];
}) {
  const [state, action, pending] = useActionState(updateInquiry, initial);

  return (
    <form action={action} style={{ display: 'grid', gap: 12, maxWidth: 420 }}>
      <input type="hidden" name="id" value={inquiry.id} />
      <label style={field}>
        <span>Lead</span>
        <select name="lead_id" required defaultValue={inquiry.lead_id} style={input}>
          {leads.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      <label style={field}>
        <span>Type</span>
        <select name="kind" defaultValue={inquiry.kind} style={input}>
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </label>
      <label style={field}>
        <span>Propriété — optionnel</span>
        <select name="property_id" defaultValue={inquiry.property_id ?? ''} style={input}>
          <option value="">— Aucune —</option>
          {properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <label style={field}>
        <span>Message</span>
        <textarea name="message" required rows={4} maxLength={2000} defaultValue={inquiry.message} style={input} />
      </label>

      {state.error && <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p>}

      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <button type="submit" disabled={pending} style={{ padding: 10 }}>
          {pending ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <Link href="/inquiries">Annuler</Link>
      </div>
    </form>
  );
}
