'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { updateAppointment, type AppointmentState } from '../../actions';
import { WhenField } from '../../when-field';
import type { LeadOption } from '../../appointment-form';

const initial: AppointmentState = {};
const field: React.CSSProperties = { display: 'grid', gap: 4 };
const input: React.CSSProperties = { padding: 8 };

export type AppointmentValues = {
  id: string;
  title: string;
  starts_at: string;
  lead_id: string | null;
};

export function AppointmentEditForm({ appointment, leads }: { appointment: AppointmentValues; leads: LeadOption[] }) {
  const [state, action, pending] = useActionState(updateAppointment, initial);

  return (
    <form action={action} style={{ display: 'grid', gap: 12, maxWidth: 420 }}>
      <input type="hidden" name="id" value={appointment.id} />
      <label style={field}>
        <span>Titre</span>
        <input name="title" required defaultValue={appointment.title} style={input} />
      </label>
      <label style={field}>
        <span>Date et heure</span>
        <WhenField defaultIso={appointment.starts_at} style={input} />
      </label>
      <label style={field}>
        <span>Lead — optionnel</span>
        <select name="lead_id" defaultValue={appointment.lead_id ?? ''} style={input}>
          <option value="">— Aucun —</option>
          {leads.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </label>

      {state.error && <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p>}

      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <button type="submit" disabled={pending} style={{ padding: 10 }}>
          {pending ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <Link href="/appointments">Annuler</Link>
      </div>
    </form>
  );
}
