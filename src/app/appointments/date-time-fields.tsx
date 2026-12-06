'use client';

import { useState } from 'react';

/** Split a stored UTC ISO string into local date (YYYY-MM-DD) + time (HH:MM). */
function splitIso(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: '', time: '' };
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString();
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}

/**
 * Separate "Date" and "Heure" inputs, like the prototype's event modal, that
 * together submit a timezone-correct UTC ISO string in a hidden `starts_at`
 * field (the appointments table stores a single timestamp). The visible values
 * are local wall-clock; new Date(`${date}T${time}`).toISOString() captures the
 * intended instant in the browser's timezone.
 *
 * Renders two `.form-field` cells, so it drops straight into a `.form-grid`.
 */
export function DateTimeFields({
  defaultIso = '',
  defaultDate = '',
  defaultTime = '10:00',
  idPrefix = 'af',
}: {
  defaultIso?: string;
  defaultDate?: string;
  defaultTime?: string;
  idPrefix?: string;
}) {
  const init = defaultIso ? splitIso(defaultIso) : { date: defaultDate, time: defaultTime };
  const [date, setDate] = useState(init.date);
  const [time, setTime] = useState(init.time || defaultTime);
  const iso = date && time ? new Date(`${date}T${time}`).toISOString() : '';

  return (
    <>
      <div className="form-field">
        <label htmlFor={`${idPrefix}-date`}>Date *</label>
        <input id={`${idPrefix}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
      </div>
      <div className="form-field">
        <label htmlFor={`${idPrefix}-time`}>Heure *</label>
        <input id={`${idPrefix}-time`} type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
      </div>
      <input type="hidden" name="starts_at" value={iso} />
    </>
  );
}
