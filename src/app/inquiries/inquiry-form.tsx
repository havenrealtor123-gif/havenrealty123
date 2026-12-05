'use client';

import { useActionState } from 'react';
import { addInquiry, type InquiryState } from './actions';
import { KINDS } from './constants';

const initial: InquiryState = {};
const field: React.CSSProperties = { display: 'grid', gap: 4 };
const input: React.CSSProperties = { padding: 8 };

export type LeadOption = { id: string; name: string };
export type PropertyOption = { id: string; label: string };

export function InquiryForm({
  leads,
  properties,
  defaultLeadId = '',
  defaultPropertyId = '',
}: {
  leads: LeadOption[];
  properties: PropertyOption[];
  defaultLeadId?: string;
  defaultPropertyId?: string;
}) {
  const [state, action, pending] = useActionState(addInquiry, initial);

  if (leads.length === 0) {
    return <p>Ajoute d’abord un lead avant de créer une demande.</p>;
  }

  return (
    <form action={action} style={{ display: 'grid', gap: 12, maxWidth: 420 }}>
      <label style={field}>
        <span>Lead</span>
        <select name="lead_id" required defaultValue={defaultLeadId} style={input}>
          <option value="" disabled>
            — Choisir un lead —
          </option>
          {leads.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      <label style={field}>
        <span>Type</span>
        <select name="kind" defaultValue={KINDS[0]} style={input}>
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </label>
      <label style={field}>
        <span>Propriété — optionnel</span>
        <select name="property_id" defaultValue={defaultPropertyId} style={input}>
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
        <textarea name="message" required rows={4} maxLength={2000} style={input} />
      </label>

      {state.error && <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p>}
      {state.message && <p style={{ color: '#1a7f37', margin: 0 }}>{state.message}</p>}

      <button type="submit" disabled={pending} style={{ padding: 10 }}>
        {pending ? 'Ajout…' : 'Ajouter la demande'}
      </button>
    </form>
  );
}
