'use client';

import { useState } from 'react';

/** Convert a stored UTC ISO string to a value for <input type="datetime-local">
 *  (local wall-clock, "YYYY-MM-DDTHH:MM"), in the browser's timezone. */
function toLocalInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

/**
 * A datetime-local picker that submits a timezone-correct UTC ISO string in a
 * hidden `starts_at` field. The visible value is local wall-clock; the browser
 * knows the user's timezone, so new Date(local).toISOString() captures the
 * intended instant. `defaultDate` (YYYY-MM-DD) pre-fills the day at 09:00 local.
 */
export function WhenField({
  defaultIso = '',
  defaultDate = '',
  style,
}: {
  defaultIso?: string;
  defaultDate?: string;
  style?: React.CSSProperties;
}) {
  const initial = defaultIso ? toLocalInputValue(defaultIso) : defaultDate ? `${defaultDate}T09:00` : '';
  const [local, setLocal] = useState(initial);
  const iso = local ? new Date(local).toISOString() : '';

  return (
    <>
      <input type="datetime-local" value={local} onChange={(e) => setLocal(e.target.value)} required style={style} />
      <input type="hidden" name="starts_at" value={iso} />
    </>
  );
}
