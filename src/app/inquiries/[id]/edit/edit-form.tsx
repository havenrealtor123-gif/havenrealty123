'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { Ico } from '../../../../lib/ui/icons';
import { updateInquiry, type InquiryState } from '../../actions';
import { KINDS } from '../../constants';
import type { LeadOption, PropertyOption } from '../../inquiry-form';

const initial: InquiryState = {};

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
    <form action={action} className="stack">
      <input type="hidden" name="id" value={inquiry.id} />
      <div className="form-grid">
        <div className="form-field">
          <label htmlFor="ie-lead">Lead *</label>
          <select id="ie-lead" name="lead_id" required defaultValue={inquiry.lead_id}>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="ie-kind">Type</label>
          <select id="ie-kind" name="kind" defaultValue={inquiry.kind}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="ie-prop">Propriété</label>
          <select id="ie-prop" name="property_id" defaultValue={inquiry.property_id ?? ''}>
            <option value="">— Aucune —</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field full">
          <label htmlFor="ie-message">Message</label>
          <textarea id="ie-message" name="message" required rows={4} maxLength={2000} defaultValue={inquiry.message} />
        </div>
      </div>

      {state.error ? <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p> : null}

      <div className="inline">
        <button type="submit" className="btn primary" disabled={pending}>
          <Ico name="check" />
          {pending ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <Link className="btn" href="/inquiries">
          Annuler
        </Link>
      </div>
    </form>
  );
}
