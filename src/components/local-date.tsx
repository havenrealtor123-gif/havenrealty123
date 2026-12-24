'use client';

import { useSyncExternalStore } from 'react';

const never = () => () => {};

/** False on the server and while hydrating, true afterwards. */
export const useInBrowser = () => useSyncExternalStore(never, () => true, () => false);

/** Zone to format with: UTC until the page is live (same text on both sides), then the agent's own. */
const zone = (live: boolean) => (live ? undefined : 'UTC');

export const timeText = (iso: string, live: boolean) =>
  new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: zone(live) });

/** yyyy-mm-dd of an instant (Swedish dates are written that way). */
export const dayKey = (iso: string, live: boolean) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: zone(live) });

/** Hour of an instant in the agent's time zone; the server only knows its own. */
export function LocalTime({ iso }: { iso: string }) {
  return <>{timeText(iso, useInBrowser())}</>;
}

/** Day and month in the date tile, in the agent's time zone. */
export function LocalDateBox({ iso }: { iso: string }) {
  const timeZone = zone(useInBrowser());
  const d = new Date(iso);
  return (
    <span className="date-box">
      <strong>{d.toLocaleDateString('fr-FR', { day: 'numeric', timeZone })}</strong>
      <span>{d.toLocaleDateString('fr-FR', { month: 'short', timeZone }).replace('.', '').toUpperCase()}</span>
    </span>
  );
}
