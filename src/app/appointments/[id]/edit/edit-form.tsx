'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { Ico } from '../../../../lib/ui/icons';
import { updateAppointment, type AppointmentState } from '../../actions';
import { APPOINTMENT_TYPES } from '../../constants';
import { WhenField } from '../../when-field';
import type { LeadOption } from '../../appointment-form';

const initial: AppointmentState = {};

export type AppointmentValues = {
  id: string;
  title: string;
  starts_at: string;
  type: string;
  lead_id: string | null;
};

export function AppointmentEditForm({ appointment, leads }: { appointment: AppointmentValues; leads: LeadOption[] }) {
  const [state, action, pending] = useActionState(updateAppointment, initial);

  return (
    <form action={action} className="stack">
      <input type="hidden" name="id" value={appointment.id} />
      <div className="form-grid">
        <div className="form-field full">
          <label htmlFor="ae-title">Titre *</label>
          <input id="ae-title" name="title" required defaultValue={appointment.title} />
        </div>
        <div className="form-field">
          <label htmlFor="ae-when">Date et heure *</label>
          <WhenField defaultIso={appointment.starts_at} />
        </div>
        <div className="form-field">
          <label htmlFor="ae-type">Type</label>
          <select id="ae-type" name="type" defaultValue={appointment.type}>
            {APPOINTMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="ae-lead">Lead</label>
          <select id="ae-lead" name="lead_id" defaultValue={appointment.lead_id ?? ''}>
            <option value="">— Aucun —</option>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {state.error ? <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p> : null}

      <div className="inline">
        <button type="submit" className="btn primary" disabled={pending}>
          <Ico name="check" />
          {pending ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <Link className="btn" href="/appointments">
          Annuler
        </Link>
      </div>
    </form>
  );
}
