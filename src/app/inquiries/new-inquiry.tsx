'use client';

import { useCallback, useState } from 'react';
import { Modal } from '../../components/modal';
import { Ico } from '../../lib/ui/icons';
import { InquiryForm, type LeadOption, type PropertyOption } from './inquiry-form';

/** "Ajouter une demande" and its pop-up. Coming from a lead or a listing, it opens by itself, pre-filled. */
export function NewInquiry({ leads, properties, defaultLeadId, defaultPropertyId }: {
  leads: LeadOption[]; properties: PropertyOption[]; defaultLeadId: string; defaultPropertyId: string;
}) {
  const [open, setOpen] = useState(Boolean(defaultLeadId || defaultPropertyId));
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" className="btn primary" onClick={() => setOpen(true)}>
        <Ico name="plus" />
        Ajouter une demande
      </button>
      {open ? (
        <Modal title="Nouvelle demande" onClose={close}>
          <InquiryForm leads={leads} properties={properties} defaultLeadId={defaultLeadId} defaultPropertyId={defaultPropertyId} onDone={close} />
        </Modal>
      ) : null}
    </>
  );
}
