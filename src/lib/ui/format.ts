// Formatting helpers, mirroring the prototype's app.js helpers but using EUR,
// because the real CRM stores euro prices (the prototype used fictitious USD).

export const money = (n: number): string =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n || 0);

export const num = (n: number): string => new Intl.NumberFormat('fr-FR').format(n || 0);

/** Compact money, e.g. 1 250 000 → "1,25 M€", 540 000 → "540 k€". */
export const compact = (n: number): string => {
  if (!n) return money(0);
  if (n >= 1e6) return `${(n / 1e6).toFixed(2).replace(/0$/, '').replace(/[.,]$/, '')} M€`;
  if (n >= 1000) return `${Math.round(n / 1000)} k€`;
  return money(n);
};

/** Short date like "12 déc." from an ISO date (yyyy-mm-dd) or Date. */
export const dateFmt = (
  d: string | Date | null | undefined,
  opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' },
): string => {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d.length === 10 ? d + 'T12:00:00' : d) : d;
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('fr-FR', opts);
};

/** "Il y a 18 min" / "Il y a 3 h" / "Hier" / short date — for activity feeds. */
export const relativeTime = (iso: string): string => {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '—';
  const mins = Math.round((Date.now() - then) / 60000);
  if (mins < 1) return "À l'instant";
  if (mins < 60) return `Il y a ${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `Il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'Hier';
  if (days < 7) return `Il y a ${days} j`;
  return dateFmt(iso, { day: 'numeric', month: 'short' });
};

/** Two-letter initials from a name, like the prototype's `initials()`. */
export const initials = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0] || '')
    .join('')
    .toUpperCase() || '?';

/** Today's date key yyyy-mm-dd in local time. */
export const todayKey = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
