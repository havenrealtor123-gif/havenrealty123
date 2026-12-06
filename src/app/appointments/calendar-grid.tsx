'use client';

import { useState } from 'react';
import Link from 'next/link';
import { EventModal } from './event-modal';
import type { LeadOption } from './appointment-form';

export type DayCell = {
  key: string;
  dayNum: number;
  out: boolean;
  isToday: boolean;
  events: { id: string; title: string; time: string; done: boolean }[];
};

const WEEK = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

/**
 * The month grid. Clicking a day number opens the shared event popup pre-filled
 * for that day (like the prototype's `cal-day` → `eventModal`); events stay links
 * to their edit page. One modal instance serves the whole grid.
 */
export function CalendarGrid({ days, leads }: { days: DayCell[]; leads: LeadOption[] }) {
  const [date, setDate] = useState<string | null>(null);

  return (
    <>
      <div className="calendar-wrap">
        <div className="calendar">
          {WEEK.map((x) => (
            <div className="cal-week" key={x}>
              {x}
            </div>
          ))}
          {days.map((d) => (
            <div className={`cal-day ${d.out ? 'out' : ''} ${d.isToday ? 'today' : ''}`} key={d.key}>
              <span
                className="cal-num"
                role="button"
                tabIndex={0}
                aria-label={`Ajouter un événement le ${d.key}`}
                onClick={() => setDate(d.key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setDate(d.key);
                  }
                }}
                style={{ cursor: 'pointer' }}
              >
                {d.dayNum}
              </span>
              {d.events.map((e) => (
                <Link className={`event ${e.done ? '' : 'green'}`} href={`/appointments/${e.id}/edit`} title={e.title} key={e.id}>
                  {e.time} {e.title}
                </Link>
              ))}
            </div>
          ))}
        </div>
      </div>
      <EventModal open={date !== null} onClose={() => setDate(null)} leads={leads} defaultDate={date ?? ''} />
    </>
  );
}
