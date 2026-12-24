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

export type Point = [number, number];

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
  /** Outline drawn on the map, [latitude, longitude] corners; empty when none. */
  zone: Point[];
  sort: string;
};

type Raw = Record<string, string | string[] | undefined>;

const ZONE_MAX = 40;
/** "48.8566_2.3522_…": nothing to escape in an address. About 1 m of precision. */
export const writeZone = (zone: Point[]) => zone.flat().map((n) => String(Number(n.toFixed(5)))).join('_');
export function readZone(text: string): Point[] {
  const parts = text.length > 1000 ? [] : text.split('_');
  if (parts.length < 6 || parts.length % 2 || parts.length > ZONE_MAX * 2 || !parts.every((part) => /^-?\d{1,3}(\.\d{1,6})?$/.test(part))) return [];
  const zone = Array.from({ length: parts.length / 2 }, (_, i): Point => [Number(parts[i * 2]), Number(parts[i * 2 + 1])]);
  return zone.every(([lat, lng]) => Math.abs(lat) <= 90 && Math.abs(lng) <= 180) ? zone : [];
}

/** Winding rule: a hand-drawn line that crosses itself where it closes leaves no hole. */
export function inZone([lat, lng]: Point, zone: Point[]): boolean {
  let turns = 0;
  zone.forEach(([aLat, aLng], i) => {
    const [bLat, bLng] = zone[(i + 1) % zone.length];
    const side = (bLng - aLng) * (lat - aLat) - (lng - aLng) * (bLat - aLat);
    if (aLat <= lat && bLat > lat && side > 0) turns++;
    else if (aLat > lat && bLat <= lat && side < 0) turns--;
  });
  return turns !== 0;
}

/** Fewer corners for the same outline (Ramer–Douglas–Peucker), so that it fits in an address. */
export function simplify(line: Point[], most = 30): Point[] {
  const cut = (points: Point[], gap: number): Point[] => {
    const [a, b] = [points[0], points[points.length - 1]];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    let far = 0, at = 0;
    for (let i = 1; i < points.length - 1; i++) {
      const p = points[i];
      // Distance to the segment, not to the endless line: the outline ends where it began.
      const along = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      const away = Math.hypot(p[0] - a[0] - along * dx, p[1] - a[1] - along * dy);
      if (away > far) { far = away; at = i; }
    }
    return far > gap ? [...cut(points.slice(0, at + 1), gap).slice(0, -1), ...cut(points.slice(at), gap)] : points.length > 1 ? [a, b] : points;
  };
  let gap = 2, kept = cut(line, gap);
  while (kept.length > most) kept = cut(line, (gap *= 1.5));
  return kept;
}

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
    zone: readZone(one('zone')),
    sort: SORTS.some((item) => item.key === one('tri')) ? one('tri') : 'recents',
  };
}

/** The same criteria as address parameters, empty ones left out. */
export function writeCriteria(c: Criteria): [string, string][] {
  const pairs: [string, string | number | null][] = [
    ['transaction', c.transaction], ['lieu', c.place], ['type', c.type], ['prix_min', c.min], ['prix_max', c.max],
    ['chambres', c.beds || ''], ['bains', c.baths || ''], ['surface', c.surface],
    ...c.features.map((code): [string, string] => ['equip', code]),
    ['zone', writeZone(c.zone)],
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
    // The position the visitor is shown: for a masked address, the rounded centre of its area.
    if (c.zone.length && (p.latitude === null || p.longitude === null || !inZone([p.latitude, p.longitude], c.zone))) return false;
    if (!words.length) return !c.place;
    const place = `-${fold([p.address, p.neighborhood, p.city, p.state, p.zip].filter(Boolean).join(' '))}`;
    return words.every((word) => place.includes(`-${word}`));
  });
  if (c.sort === 'prix-asc') return found.sort((a, b) => a.price - b.price);
  if (c.sort === 'prix-desc') return found.sort((a, b) => b.price - a.price);
  if (c.sort === 'surface') return found.sort((a, b) => (b.surface ?? 0) - (a.surface ?? 0));
  return found; // already newest first
}
