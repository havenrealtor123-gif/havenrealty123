'use client';

import { useState } from 'react';
import { Ico } from '../../../lib/ui/icons';
import { EventModal } from '../../appointments/event-modal';
import type { LeadOption } from '../../appointments/appointment-form';

/**
 * "Rendez-vous" button on the lead detail page: opens the shared event popup
 * (like the prototype's `new-event-lead`) pre-filled for a follow-up with this
 * lead — title "Suivi · <name>", type "Appel", prospect preselected — instead of
 * navigating to a separate page.
 */
export function ScheduleLeadEvent({
  leads,
  leadId,
  leadName,
  defaultDate,
}: {
  leads: LeadOption[];
  leadId: string;
  leadName: string;
  defaultDate: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}>
        <Ico name="calendar" />
        Rendez-vous
      </button>
      <EventModal
        open={open}
        onClose={() => setOpen(false)}
        leads={leads}
        defaultDate={defaultDate}
        defaultTitle={`Suivi · ${leadName}`}
        defaultType="Appel"
        defaultLeadId={leadId}
      />
    </>
  );
}
