'use client';

import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Ico } from '../../../lib/ui/icons';
import { AutoSelect } from '../../../components/form-controls';
import { Modal } from '../../../components/modal';
import { setLeadStageDetail, setLeadTemp, type LeadState } from '../actions';
import { STAGES, TEMPERATURES } from '../constants';

const initial: LeadState = {};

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
            {state.error ? <p className="form-msg error" role="alert">{state.error}</p> : null}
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

/** "Étape" of "Suivi commercial", saved on selection. */
export function StageSelect({ id, stage, name }: { id: string; stage: string; name: string }) {
  return <AutoSelect action={setLeadStageDetail} fields={{ id }} name="stage" value={stage} options={STAGES} label={`Étape de ${name}`} />;
}

/** "Température" of "Suivi commercial", saved on selection. */
export function TempSelect({ id, temperature, name }: { id: string; temperature: string; name: string }) {
  return <AutoSelect action={setLeadTemp} fields={{ id }} name="temperature" value={temperature} options={TEMPERATURES} label={`Température de ${name}`} />;
}
