'use client';

import { useActionState } from 'react';
import { Ico } from '../../lib/ui/icons';
import { addAppointment, type AppointmentState } from './actions';
import { APPOINTMENT_TYPES } from './constants';
import { WhenField } from './when-field';

const initial: AppointmentState = {};

export type LeadOption = { id: string; name: string };

export function AppointmentForm({
  leads,
  defaultLeadId = '',
  defaultDate = '',
}: {
  leads: LeadOption[];
  defaultLeadId?: string;
  defaultDate?: string;
}) {
  const [state, action, pending] = useActionState(addAppointment, initial);

  return (
    <form action={action} className="stack">
      <div className="form-grid">
        <div className="form-field full">
          <label htmlFor="af-title">Titre *</label>
          <input id="af-title" name="title" required placeholder="Visite appartement…" />
        </div>
        <div className="form-field">
          <label htmlFor="af-when">Date et heure *</label>
          <WhenField defaultDate={defaultDate} />
        </div>
        <div className="form-field">
          <label htmlFor="af-type">Type</label>
          <select id="af-type" name="type" defaultValue="Visite">
            {APPOINTMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="af-lead">Lead</label>
          <select id="af-lead" name="lead_id" defaultValue={defaultLeadId}>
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
      {state.message ? <p style={{ color: '#1a7f37', margin: 0 }}>{state.message}</p> : null}

      <div>
        <button type="submit" className="btn primary" disabled={pending}>
          <Ico name="check" />
          {pending ? 'Ajout…' : 'Créer le rendez-vous'}
        </button>
      </div>
    </form>
  );
}
