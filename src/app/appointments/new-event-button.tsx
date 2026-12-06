'use client';

import { useState } from 'react';
import { Ico } from '../../lib/ui/icons';
import { EventModal } from './event-modal';
import type { LeadOption } from './appointment-form';

/** "Nouvel événement" header button on the calendar: opens the shared event
 * popup (like the prototype) instead of navigating to a separate page. */
export function NewEventButton({ leads, defaultDate }: { leads: LeadOption[]; defaultDate: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className="btn primary" onClick={() => setOpen(true)}>
        <Ico name="plus" />
        Nouvel événement
      </button>
      <EventModal open={open} onClose={() => setOpen(false)} leads={leads} defaultDate={defaultDate} />
    </>
  );
}
