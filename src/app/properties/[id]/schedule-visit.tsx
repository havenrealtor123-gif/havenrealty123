'use client';

import { useState } from 'react';
import { Ico } from '../../../lib/ui/icons';
import { EventModal } from '../../appointments/event-modal';
import type { LeadOption } from '../../appointments/appointment-form';

/**
 * "Planifier une visite" button on the property detail page: opens the shared
 * event popup (like the prototype) pre-filled for a visit of this property,
 * instead of navigating to a separate page.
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

  return (
    <>
      <button type="button" className="btn primary" onClick={() => setOpen(true)}>
        <Ico name="calendar" />
        Planifier une visite
      </button>
      <EventModal
        open={open}
        onClose={() => setOpen(false)}
        leads={leads}
        defaultDate={defaultDate}
        defaultTitle={`Visite · ${address}`}
      />
    </>
  );
}
