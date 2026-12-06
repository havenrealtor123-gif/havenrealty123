'use client';

import { useActionState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Ico } from '../../lib/ui/icons';
import { addAppointment, type AppointmentState } from './actions';
import { APPOINTMENT_TYPES } from './constants';
import { DateTimeFields } from './date-time-fields';
import type { LeadOption } from './appointment-form';

const initial: AppointmentState = {};

/**
 * The prototype's `eventModal` as a reusable popup: Titre, Type, Date, Heure,
 * Prospect, with Annuler / Enregistrer. Controlled via `open`/`onClose`; submits
 * through the shared `addAppointment` server action (Date + Heure recombine into
 * the single `starts_at` timestamp). The inner form is keyed on its defaults so a
 * different target day/title remounts it with fresh values.
 */
export function EventModal({
  open,
  onClose,
  leads,
  defaultDate,
  defaultTitle = '',
  defaultType = 'Visite',
  defaultLeadId = '',
}: {
  open: boolean;
  onClose: () => void;
  leads: LeadOption[];
  defaultDate: string;
  defaultTitle?: string;
  defaultType?: string;
  defaultLeadId?: string;
}) {
  const [state, action, pending] = useActionState(addAppointment, initial);
  const router = useRouter();
  const handled = useRef<AppointmentState>(initial);

  // When the modal opens, snapshot the current action state so only a *new*
  // successful submit (a new state object) closes it — reopening never re-closes.
  useEffect(() => {
    if (open) handled.current = state;
    // Intentionally runs on open only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open && state !== handled.current && state.message) {
      handled.current = state;
      onClose();
      router.refresh();
    }
  }, [open, state, onClose, router]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-back"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="modal" role="dialog" aria-modal="true" aria-label="Nouvel événement">
        <div className="modal-head">
          <h2>Nouvel événement</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <Ico name="x" />
          </button>
        </div>
        <form action={action} key={`${defaultDate}|${defaultTitle}|${defaultType}|${defaultLeadId}`}>
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="sv-title">Titre *</label>
              <input id="sv-title" name="title" required defaultValue={defaultTitle} />
            </div>
            <div className="form-field">
              <label htmlFor="sv-type">Type</label>
              <select id="sv-type" name="type" defaultValue={defaultType}>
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
              <select id="sv-lead" name="lead_id" defaultValue={defaultLeadId}>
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
            <button type="button" className="btn" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" className="btn primary" disabled={pending}>
              {pending ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
