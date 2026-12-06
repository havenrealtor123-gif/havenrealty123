'use client';

import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Ico } from '../../../lib/ui/icons';
import { setLeadStageDetail, setLeadTemp, type LeadState } from '../actions';
import { STAGES, TEMPERATURES } from '../constants';

const initial: LeadState = {};

/** Modal shell reproducing the prototype's `modal()` markup (overlay, dialog,
 * header with a close button), with Escape-to-close and body scroll lock. */
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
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
  }, [onClose]);

  return (
    <div
      className="modal-back"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <Ico name="x" />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

/**
 * Generic "button → popup form" used for every action on the lead detail page
 * (Modifier, Nouveau message, Rédiger, Ajouter une note, Journaliser un appel,
 * Gérer les favoris). The form fields are passed as children (rendered by the
 * server page), the server action is passed in, and the popup closes and
 * refreshes the page on success — mirroring the prototype's modal forms.
 */
export function ActionPopup({
  leadId,
  title,
  submitLabel,
  action,
  triggerLabel,
  triggerIcon,
  triggerClass = 'btn',
  intro,
  children,
}: {
  leadId: string;
  title: string;
  submitLabel: string;
  action: (prev: LeadState, formData: FormData) => Promise<LeadState>;
  triggerLabel: string;
  triggerIcon: string;
  triggerClass?: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, initial);
  const router = useRouter();
  const handled = useRef<LeadState>(initial);

  const openModal = () => {
    handled.current = state;
    setOpen(true);
  };

  useEffect(() => {
    if (open && state !== handled.current && state.message) {
      handled.current = state;
      setOpen(false);
      router.refresh();
    }
  }, [open, state, router]);

  return (
    <>
      <button type="button" className={triggerClass} onClick={openModal}>
        <Ico name={triggerIcon} />
        {triggerLabel}
      </button>

      {open ? (
        <Modal title={title} onClose={() => setOpen(false)}>
          {intro}
          <form action={formAction}>
            <input type="hidden" name="id" value={leadId} />
            {children}
            {state.error ? <p style={{ color: '#c0262d', margin: '10px 0 0' }}>{state.error}</p> : null}
            <div className="modal-actions">
              <button type="button" className="btn" onClick={() => setOpen(false)}>
                Annuler
              </button>
              <button type="submit" className="btn primary" disabled={pending}>
                {pending ? 'Enregistrement…' : submitLabel}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

/** "Étape" selector in "Suivi commercial": submits on change, same STAGES as the
 * edit popup, so both stay in sync. */
export function StageSelect({ id, stage, name }: { id: string; stage: string; name: string }) {
  return (
    <form action={setLeadStageDetail}>
      <input type="hidden" name="id" value={id} />
      <select
        name="stage"
        defaultValue={stage}
        aria-label={`Étape de ${name}`}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
      >
        {STAGES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
    </form>
  );
}

/** "Température" selector in "Suivi commercial": submits on change. */
export function TempSelect({ id, temperature, name }: { id: string; temperature: string; name: string }) {
  return (
    <form action={setLeadTemp}>
      <input type="hidden" name="id" value={id} />
      <select
        name="temperature"
        defaultValue={temperature}
        aria-label={`Température de ${name}`}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
      >
        {TEMPERATURES.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
    </form>
  );
}
