// Search criteria of the public property search: read from the address, applied to
// listings, written back to links. Framework-free, and it only knows the shape of a
// public listing, not where it comes from: the listings of an MLS feed can later be
// mapped to MicropageListing and go through the same functions.

import { shownSurface, type Lang } from './i18n';
import { fold, type MicropageListing } from './micropage';

/** Stored in properties.features; the database accepts these codes only. */
export const FEATURES = [
  { code: 'piscine', label: 'Piscine' },
  { code: 'garage', label: 'Garage' },
  { code: 'jardin', label: 'Jardin' },
  { code: 'bord-eau', label: 'Bord de l’eau' },
  { code: 'neuf', label: 'Construction neuve' },
  { code: 'cheminee', label: 'Cheminée' },
  { code: 'visite-libre', label: 'Visite libre' },
  { code: 'plain-pied', label: 'Plain-pied' },
] as const;
export const featureLabels = (codes: readonly string[] | null | undefined) =>
  FEATURES.filter((item) => codes?.includes(item.code)).map((item) => item.label);

export const SEARCH_TYPES = ['Maison', 'Condo', 'Townhouse', 'Appartement', 'Villa', 'Terrain'];
export const SORTS = [
  { key: 'recents', label: 'Plus récents' },
  { key: 'prix-asc', label: 'Prix croissant' },
  { key: 'prix-desc', label: 'Prix décroissant' },
  { key: 'surface', label: 'Plus grande surface' },
] as const;
export const PAGE_SIZE = 12;

export type Criteria = {
  transaction: '' | 'Vente' | 'Location';
  place: string;
  type: string;
  min: number | null;
  max: number | null;
  beds: number;
  baths: number;
  /** In the visitor's unit: square metres in French, SQ FT in English. */
  surface: number | null;
  features: string[];
  sort: string;
};

type Raw = Record<string, string | string[] | undefined>;

export function readCriteria(raw: Raw): Criteria {
  const all = (key: string) => [raw[key] ?? []].flat();
  const one = (key: string) => (all(key)[0] ?? '').trim();
  const amount = (key: string) => {
    const digits = one(key).replace(/[\s,]/g, '');
    return /^\d{1,15}(\.\d+)?$/.test(digits) ? Number(digits) : null;
  };
  const atLeast = (key: string) => (/^[1-5]$/.test(one(key)) ? Number(one(key)) : 0);
  const transaction = one('transaction');
  return {
    transaction: transaction === 'Vente' || transaction === 'Location' ? transaction : '',
    place: one('lieu').slice(0, 100),
    type: SEARCH_TYPES.includes(one('type')) ? one('type') : '',
    min: amount('prix_min') || null,
    max: amount('prix_max'),
    beds: atLeast('chambres'),
    baths: atLeast('bains'),
    surface: amount('surface') || null,
    features: FEATURES.map((item) => item.code as string).filter((code) => all('equip').includes(code)),
    sort: SORTS.some((item) => item.key === one('tri')) ? one('tri') : 'recents',
  };
}

/** The same criteria as address parameters, empty ones left out. */
export function writeCriteria(c: Criteria): [string, string][] {
  const pairs: [string, string | number | null][] = [
    ['transaction', c.transaction], ['lieu', c.place], ['type', c.type], ['prix_min', c.min], ['prix_max', c.max],
    ['chambres', c.beds || ''], ['bains', c.baths || ''], ['surface', c.surface],
    ...c.features.map((code): [string, string] => ['equip', code]),
    ['tri', c.sort === 'recents' ? '' : c.sort],
  ];
  return pairs.filter(([, value]) => value !== '' && value !== null).map(([key, value]) => [key, String(value)]);
}

export const advancedCount = (c: Criteria) => c.features.length + (c.surface ? 1 : 0);
/** Number of filters in use; the sort order is not one. */
export const filterCount = (c: Criteria) => writeCriteria({ ...c, sort: 'recents' }).length;
export const pricesReversed = (c: Pick<Criteria, 'min' | 'max'>) => c.min !== null && c.max !== null && c.min > c.max;

export function searchListings(listings: MicropageListing[], c: Criteria, unit: 'm²' | 'ft²', lang: Lang): MicropageListing[] {
  if (pricesReversed(c)) return [];
  // Every word must start a word of the place: "kipe conakry", "43215", "12 main".
  const words = fold(c.place).split('-').filter(Boolean);
  const found = listings.filter((p) => {
    const land = p.type === 'Terrain';
    if (c.transaction && p.transaction !== c.transaction) return false;
    if (c.type && p.type !== c.type) return false;
    if (c.min !== null && p.price < c.min) return false;
    if (c.max !== null && p.price > c.max) return false;
    if (c.beds && (land || (p.bedrooms ?? 0) < c.beds)) return false;
    if (c.baths && (land || (p.baths ?? 0) < c.baths)) return false;
    if (c.surface !== null && (!p.surface || shownSurface(p.surface, unit, lang) < c.surface)) return false;
    if (c.features.some((code) => !p.features?.includes(code))) return false;
    if (!words.length) return !c.place;
    const place = `-${fold([p.address, p.neighborhood, p.city, p.state, p.zip].filter(Boolean).join(' '))}`;
    return words.every((word) => place.includes(`-${word}`));
  });
  if (c.sort === 'prix-asc') return found.sort((a, b) => a.price - b.price);
  if (c.sort === 'prix-desc') return found.sort((a, b) => b.price - a.price);
  if (c.sort === 'surface') return found.sort((a, b) => (b.surface ?? 0) - (a.surface ?? 0));
  return found; // already newest first
}
