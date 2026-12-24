'use client';

import { useState } from 'react';
import Link from 'next/link';
import { dayKey, timeText, useInBrowser } from '../../components/local-date';
import { Ico } from '../../lib/ui/icons';
import { EventModal } from './event-modal';
import { TYPE_TONES, type LeadOption } from './constants';

export type DayCell = { key: string; dayNum: number; out: boolean };
export type CalendarEvent = { id: string; title: string; starts_at: string; type: string; done: boolean };

const WEEK = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

/**
 * The month grid. A click on a day opens the shared event popup pre-filled for
 * that day; events stay links to their edit page. Days and hours follow the
 * agent's time zone.
 */
export function CalendarGrid({ days, events, today, leads }: { days: DayCell[]; events: CalendarEvent[]; today: string; leads: LeadOption[] }) {
  const [date, setDate] = useState<string | null>(null);
  const live = useInBrowser();
  const todayKey = live ? dayKey(new Date().toISOString(), true) : today;

  const byDay = new Map<string, CalendarEvent[]>();
  for (const e of events) {
    const key = dayKey(e.starts_at, live);
    byDay.set(key, [...(byDay.get(key) ?? []), e]);
  }

  return (
    <>
      <div className="calendar">
        {WEEK.map((x) => (
          <div className="cal-week" key={x}>
            {x}
          </div>
        ))}
        {days.map((d) => (
          <div
            className={`cal-day ${d.out ? 'out' : ''} ${d.key === todayKey ? 'today' : ''}`}
            key={d.key}
            onClick={(e) => {
              if (!(e.target as Element).closest('a, button')) setDate(d.key);
            }}
          >
            <button
              type="button"
              className="cal-add"
              aria-label={`Ajouter un événement le ${new Date(`${d.key}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' })}`}
              aria-current={d.key === todayKey ? 'date' : undefined}
              onClick={() => setDate(d.key)}
            >
              <span className="cal-num">{d.dayNum}</span>
              <Ico name="plus" sm />
            </button>
            {(byDay.get(d.key) ?? []).map((e) => (
              <Link className={`event ${TYPE_TONES[e.type] ?? ''} ${e.done ? 'done-event' : ''}`} href={`/appointments/${e.id}/edit`} title={`${e.type} : ${e.title}${e.done ? ' (effectué)' : ''}`} key={e.id}>
                <b>{timeText(e.starts_at, live)}</b> <span>{e.title}</span>
              </Link>
            ))}
          </div>
        ))}
      </div>
      <EventModal open={date !== null} onClose={() => setDate(null)} leads={leads} defaultDate={date ?? ''} />
    </>
  );
}
