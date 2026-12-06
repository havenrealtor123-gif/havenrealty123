'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Ico } from '../../../lib/ui/icons';
import { addAppointment, type AppointmentState } from '../../appointments/actions';
import { APPOINTMENT_TYPES } from '../../appointments/constants';
import { DateTimeFields } from '../../appointments/date-time-fields';
import type { LeadOption } from '../../appointments/appointment-form';

const initial: AppointmentState = {};

/**
 * "Planifier une visite" button on the property detail page. Mirrors the
 * prototype's `eventModal`: a popup (not a separate page) with Titre, Type, Date,
 * Heure and Prospect, pre-filled for a visit of this property. Submits through the
 * shared `addAppointment` server action; Date + Heure recombine into the single
 * `starts_at` timestamp the appointments table stores.
 */
export function ScheduleVisit({
  leads,
  address,
  defaultDate,
}: {
  leads: LeadOption[];
  address: string;
  defaultDate: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(addAppointment, initial);
  const router = useRouter();
  const handled = useRef<AppointmentState>(initial);

  const openModal = () => {
    handled.current = state;
    setOpen(true);
  };
  const closeModal = () => setOpen(false);

  // Close on a fresh successful submit (each run returns a new state object, so
  // repeated identical messages still trigger), then refresh server data.
  useEffect(() => {
    if (open && state !== handled.current && state.message) {
      handled.current = state;
      setOpen(false);
      router.refresh();
    }
  }, [open, state, router]);

  // Escape to close, and lock body scroll while the modal is open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <>
      <button type="button" className="btn primary" onClick={openModal}>
        <Ico name="calendar" />
        Planifier une visite
      </button>

      {open ? (
        <div
          className="modal-back"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <section className="modal" role="dialog" aria-modal="true" aria-label="Nouvel événement">
            <div className="modal-head">
              <h2>Nouvel événement</h2>
              <button type="button" className="icon-btn" onClick={closeModal} aria-label="Fermer">
                <Ico name="x" />
              </button>
            </div>
            <form action={action}>
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="sv-title">Titre *</label>
                  <input id="sv-title" name="title" required defaultValue={`Visite · ${address}`} />
                </div>
                <div className="form-field">
                  <label htmlFor="sv-type">Type</label>
                  <select id="sv-type" name="type" defaultValue="Visite">
                    {APPOINTMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <DateTimeFields defaultDate={defaultDate} idPrefix="sv" />
                <div className="form-field">
                  <label htmlFor="sv-lead">Prospect</label>
                  <select id="sv-lead" name="lead_id" defaultValue="">
                    <option value="">Aucun prospect</option>
                    {leads.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {state.error ? <p style={{ color: '#c0262d', margin: '10px 0 0' }}>{state.error}</p> : null}

              <div className="modal-actions">
                <button type="button" className="btn" onClick={closeModal}>
                  Annuler
                </button>
                <button type="submit" className="btn primary" disabled={pending}>
                  {pending ? 'Enregistrement…' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}
