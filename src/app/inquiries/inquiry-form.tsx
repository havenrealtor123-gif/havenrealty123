'use client';

import { useActionState } from 'react';
import { Ico } from '../../lib/ui/icons';
import { addInquiry, type InquiryState } from './actions';
import { KINDS } from './constants';

const initial: InquiryState = {};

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
    return <p className="muted">Ajoutez d’abord un lead avant de créer une demande.</p>;
  }

  return (
    <form action={action} className="stack">
      <div className="form-grid">
        <div className="form-field">
          <label htmlFor="if-lead">Lead *</label>
          <select id="if-lead" name="lead_id" required defaultValue={defaultLeadId}>
            <option value="" disabled>
              — Choisir un lead —
            </option>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="if-kind">Type</label>
          <select id="if-kind" name="kind" defaultValue={KINDS[0]}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="if-prop">Propriété</label>
          <select id="if-prop" name="property_id" defaultValue={defaultPropertyId}>
            <option value="">— Aucune —</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field full">
          <label htmlFor="if-message">Message</label>
          <textarea id="if-message" name="message" required rows={4} maxLength={2000} />
        </div>
      </div>

      {state.error ? <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p> : null}
      {state.message ? <p style={{ color: '#1a7f37', margin: 0 }}>{state.message}</p> : null}

      <div>
        <button type="submit" className="btn primary" disabled={pending}>
          <Ico name="check" />
          {pending ? 'Ajout…' : 'Créer la demande'}
        </button>
      </div>
    </form>
  );
}
