// Formatting helpers, mirroring the prototype's app.js helpers. Currency and
// surface unit adapt to the agent's jurisdiction (see `localeFrom` / getAgentLocale):
// the US uses $ / ft², the euro zone € / m², and so on. EUR is the default, so
// call sites that don't yet pass a currency keep the historical behaviour.

export type SurfaceUnit = 'm²' | 'ft²';
export type AgentLocale = { currency: string; unit: SurfaceUnit };

// What agents type instead of the ISO code.
const CURRENCY_WORDS: Record<string, string> = {
  $: 'USD', US$: 'USD', $US: 'USD', 'DOLLAR': 'USD', 'DOLLARS': 'USD', '€': 'EUR', 'EURO': 'EUR', 'EUROS': 'EUR', '£': 'GBP',
  CA$: 'CAD', C$: 'CAD', $CA: 'CAD', $CAN: 'CAD', FCFA: 'XOF', CFA: 'XOF', 'F CFA': 'XOF', FG: 'GNF', DH: 'MAD', DHS: 'MAD',
};
const DOLLARS: Record<string, string> = { canada: 'CAD', australie: 'AUD', australia: 'AUD' };

/** ISO 4217 code of a typed currency ("$", "euros", "gnf"), or null when it is not one. */
export const currencyCode = (raw?: string | null, countryRaw?: string | null): string | null => {
  const typed = (raw ?? '').trim().toUpperCase();
  const code = (/^(\$|DOLLARS?)$/.test(typed) && DOLLARS[normCountry(countryRaw)]) || CURRENCY_WORDS[typed] || typed;
  return /^[A-Z]{3}$/.test(code) && KNOWN_CURRENCIES.has(code) ? code : null;
};
const KNOWN_CURRENCIES = new Set(Intl.supportedValuesOf('currency'));

// Country names (normalized: lowercased, dots and accents stripped) that use
// imperial surface units. The agent types this freely in their profile.
const IMPERIAL_COUNTRIES = new Set([
  'us',
  'usa',
  'united states',
  'united states of america',
  'etats-unis',
  'etatsunis',
  'amerique',
  'america',
]);

const normCountry = (raw?: string | null): string =>
  (raw ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ.]/g, '');

/** Derive the agent's currency + surface unit from their free-text profile. */
export const localeFrom = (currencyRaw?: string | null, countryRaw?: string | null): AgentLocale => {
  const currency = currencyCode(currencyRaw, countryRaw) ?? 'EUR';
  const country = normCountry(countryRaw);
  // Without a country, only the code "USD" ever meant square feet: a "$" does not relabel surfaces already entered.
  const imperial = IMPERIAL_COUNTRIES.has(country) || (!country && (currencyRaw ?? '').trim().toUpperCase() === 'USD');
  return { currency, unit: imperial ? 'ft²' : 'm²' };
};

export const money = (n: number, currency = 'EUR'): string =>
  new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: 0,
  }).format(n || 0);

export const num = (n: number): string => new Intl.NumberFormat('fr-FR').format(n || 0);

/** The currency's narrow symbol, e.g. EUR → "€", USD → "$". */
const currencySymbol = (currency: string): string =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' })
    .formatToParts(0)
    .find((p) => p.type === 'currency')?.value ?? currency;

/** Compact money, e.g. 1 250 000 → "1,25 M€", 540 000 → "540 k€" (or M$/k$ in USD). */
export const compact = (n: number, currency = 'EUR'): string => {
  if (!n) return money(0, currency);
  const sym = currencySymbol(currency);
  if (n >= 1e6) return `${(n / 1e6).toFixed(2).replace(/0$/, '').replace(/[.,]$/, '')} M${sym}`;
  if (n >= 1000) return `${Math.round(n / 1000)} k${sym}`;
  return money(n, currency);
};

/** Format a surface with the agent's unit, or "—" when unset. */
export const surface = (n: number | null | undefined, unit: SurfaceUnit = 'm²'): string =>
  n != null ? `${n} ${unit}` : '—';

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
