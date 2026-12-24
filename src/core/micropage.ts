// Shared, framework-free rules for the "Micropage" site type: used by the public
// page, the CRM editor and the tests. The content is stored in its own table
// (public.micropages), never in tenants.website, whose merge drops unknown keys.

import { formatPrice, formatSurface, translator, type Lang } from './i18n';
import { EMPTY_THEME, sanitizeTheme, type MicropageTheme } from './micropage-theme';

export const MICROPAGE_LAYOUTS = ['essentiel', 'immersion', 'carnet', 'riviera', 'mosaique'] as const;
export type MicropageLayout = (typeof MICROPAGE_LAYOUTS)[number];
export const isMicropageLayout = (value: unknown): value is MicropageLayout =>
  typeof value === 'string' && (MICROPAGE_LAYOUTS as readonly string[]).includes(value);

export const SOCIALS = [
  { key: 'facebook', label: 'Facebook', hosts: ['facebook.com', 'fb.com'] },
  { key: 'instagram', label: 'Instagram', hosts: ['instagram.com'] },
  { key: 'linkedin', label: 'LinkedIn', hosts: ['linkedin.com'] },
  { key: 'tiktok', label: 'TikTok', hosts: ['tiktok.com'] },
  { key: 'youtube', label: 'YouTube', hosts: ['youtube.com', 'youtu.be'] },
] as const;
export type SocialKey = (typeof SOCIALS)[number]['key'];

export const REASONS = ['Acheter', 'Louer', 'Vendre', 'Estimation', 'Autre'] as const;
export const SELLER_REASONS = ['Vendre', 'Estimation'];

export type Testimonial = { text: string; author: string; role: string; rating: number };
/** One key handover: the first photo is the cover. Shown only once `consent` is ticked. */
export type Handover = { id: string; caption: string; photos: string[]; consent: boolean; hidden: boolean };
export type AreaSetting = { key: string; image: string; hidden: boolean };

export type MicropageContent = {
  templateId: string;
  name: string;
  intro: string;
  photo: string; // haven-media path
  cover: string; // haven-media path
  phone: string;
  whatsapp: string;
  email: string;
  socials: Record<SocialKey, string>;
  figure: { value: string; label: string };
  testimonials: Testimonial[];
  featured: string[]; // listing ids; empty = most recent
  areas: AreaSetting[]; // order, image and visibility overrides
  handovers: Handover[];
  theme: MicropageTheme;
};

export type MicropageListing = {
  id: string;
  title: string;
  address: string | null;
  city: string;
  neighborhood: string;
  transaction: string;
  type: string;
  price: number;
  surface: number | null;
  rooms: number | null;
  bedrooms: number | null;
  baths: number | null;
  description: string;
  location_mode: 'exact' | 'area';
  latitude: number | null;
  longitude: number | null;
  state: string;
  zip: string | null; // null when the address is hidden
  features: string[];
};

export const FEATURED_MAX = 8;
export const FEATURED_DEFAULT = 4;
export const TESTIMONIALS_MAX = 12;
export const HANDOVERS_MAX = 20;
export const HANDOVER_PHOTOS_MAX = 10;
export const HANDOVER_CAPTION_MAX = 60;

export const EMPTY_MICROPAGE: MicropageContent = {
  templateId: '', name: '', intro: '', photo: '', cover: '', phone: '', whatsapp: '', email: '',
  socials: { facebook: '', instagram: '', linkedin: '', tiktok: '', youtube: '' },
  figure: { value: '', label: '' }, testimonials: [], featured: [], areas: [], handovers: [], theme: EMPTY_THEME,
};

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const list = (value: unknown) => (Array.isArray(value) ? value : []);

/** A media path is only trusted inside the tenant's own folder, because the
 * server signs it with a key that can read every folder. */
export const ownMedia = (value: unknown, tenant: string) => {
  const path = text(value, 300);
  return path.startsWith(`${tenant}/`) && !path.includes('..') && !path.includes('//') ? path : '';
};

/** Photos of the key handovers have their own folder: they are erased with their album. */
export const handoverPath = (tenant: string, id: string) => `${tenant}/micropage/remises/${id}.webp`;
export const smallPath = (path: string) => path.replace(/\.webp$/, '-s.webp');
const handoverPhoto = (value: unknown, tenant: string) => {
  const path = ownMedia(value, tenant);
  const id = /\/([0-9a-f-]{36})\.webp$/.exec(path)?.[1];
  return id && path === handoverPath(tenant, id) ? path : '';
};

/** Accepts "https://instagram.com/x", "instagram.com/x" or "@x"; '' when it is not that network. */
export function socialURL(key: SocialKey, raw: unknown): string {
  const value = text(raw, 200);
  if (!value) return '';
  const network = SOCIALS.find((item) => item.key === key)!;
  const handle = /^@?([\w.-]{2,60})$/.exec(value);
  if (handle && !network.hosts.some((host) => value.toLowerCase().includes(host))) {
    const prefix = key === 'linkedin' ? 'in/' : key === 'tiktok' || key === 'youtube' ? '@' : '';
    return `https://www.${network.hosts[0]}/${prefix}${handle[1]}`;
  }
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    const host = url.hostname.toLowerCase();
    if (url.username || url.password || !network.hosts.some((name) => host === name || host.endsWith(`.${name}`))) return '';
    url.protocol = 'https:';
    return url.href;
  } catch {
    return '';
  }
}

export function sanitizeMicropage(raw: unknown, tenant: string): MicropageContent {
  const r = record(raw);
  const socials = record(r.socials);
  const figure = record(r.figure);
  const seen = new Set<string>();
  const albums = new Set<string>();
  return {
    templateId: /^[a-z0-9]+(-[a-z0-9]+)*$/.test(text(r.templateId, 60)) ? text(r.templateId, 60) : '',
    name: text(r.name, 90),
    intro: text(r.intro, 400),
    photo: ownMedia(r.photo, tenant),
    cover: ownMedia(r.cover, tenant),
    phone: text(r.phone, 40),
    whatsapp: text(r.whatsapp, 40),
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(r.email, 160)) ? text(r.email, 160) : '',
    socials: Object.fromEntries(SOCIALS.map(({ key }) => [key, socialURL(key, socials[key])])) as Record<SocialKey, string>,
    figure: { value: text(figure.value, 12), label: text(figure.label, 80) },
    testimonials: list(r.testimonials).slice(0, TESTIMONIALS_MAX).map((item) => {
      const t = record(item);
      const rating = Math.round(Number(t.rating));
      return { text: text(t.text, 500), author: text(t.author, 80), role: text(t.role, 80), rating: rating >= 1 && rating <= 5 ? rating : 0 };
    }).filter((t) => t.text),
    featured: [...new Set(list(r.featured).filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 100))].slice(0, FEATURED_MAX),
    areas: list(r.areas).slice(0, 60).map((item) => {
      const a = record(item);
      return { key: text(a.key, 170), image: ownMedia(a.image, tenant), hidden: a.hidden === true };
    }).filter((a) => a.key && !seen.has(a.key) && Boolean(seen.add(a.key))),
    handovers: list(r.handovers).slice(0, HANDOVERS_MAX).map((item) => {
      const h = record(item);
      const photos = [...new Set(list(h.photos).map((path) => handoverPhoto(path, tenant)).filter(Boolean))].slice(0, HANDOVER_PHOTOS_MAX);
      return { id: text(h.id, 40), caption: text(h.caption, HANDOVER_CAPTION_MAX), photos, consent: h.consent === true, hidden: h.hidden === true };
    }).filter((h) => /^[\w-]+$/.test(h.id) && (h.caption || h.photos.length) && !albums.has(h.id) && Boolean(albums.add(h.id))),
    theme: sanitizeTheme(r.theme),
  };
}

/** First draft, filled from what the agent already entered for the full website. */
export function starterMicropage(
  site: { title: string; bio: string; agentPhoto: string; heroImage: string; publicPhone: string; publicEmail: string },
  company: string,
  tenant: string,
): MicropageContent {
  return sanitizeMicropage({
    ...EMPTY_MICROPAGE,
    name: site.title || company, intro: site.bio.slice(0, 400), photo: site.agentPhoto, cover: site.heroImage,
    phone: site.publicPhone, whatsapp: site.publicPhone, email: site.publicEmail,
  }, tenant);
}

export const fold = (value: string) => value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export type Area = { key: string; name: string; city: string; image: string; hidden: boolean; listings: MicropageListing[] };
type Located = Pick<MicropageListing, 'city' | 'neighborhood'>;

/** The area is the neighbourhood, or the city when none was entered. */
export const areaName = (p: Located) => p.neighborhood.trim() || p.city.trim();
export const areaKey = (p: Located) => [fold(p.city), fold(p.neighborhood)].filter(Boolean).join('.');
export const placeLabel = (p: Located) => [...new Set([p.neighborhood.trim(), p.city.trim()].filter(Boolean))].join(', ');

/** Areas exist only through published listings, so an empty one never shows. */
export function groupAreas(listings: MicropageListing[], settings: AreaSetting[]): Area[] {
  const map = new Map<string, Area>();
  for (const p of listings) {
    const key = areaKey(p);
    if (!key) continue;
    const setting = settings.find((item) => item.key === key);
    const area = map.get(key) ?? { key, name: areaName(p), city: p.city.trim(), image: setting?.image ?? '', hidden: setting?.hidden ?? false, listings: [] };
    area.listings.push(p);
    map.set(key, area);
  }
  const rank = new Map(settings.map((item, index) => [item.key, index]));
  return [...map.values()].sort((a, b) =>
    (rank.get(a.key) ?? 999) - (rank.get(b.key) ?? 999) || b.listings.length - a.listings.length || a.name.localeCompare(b.name, 'fr'));
}

export function featuredListings(listings: MicropageListing[], ids: string[]): MicropageListing[] {
  const chosen = ids.map((id) => listings.find((p) => p.id === id)).filter((p): p is MicropageListing => Boolean(p));
  return chosen.length ? chosen : listings.slice(0, FEATURED_DEFAULT); // already newest first
}

/** Public title; the address is never used, even in "adresse exacte" mode. */
export function listingTitle(p: Pick<MicropageListing, 'title' | 'type' | 'bedrooms'> & Located, lang: Lang = 'fr'): string {
  if (p.title.trim()) return p.title.trim();
  const type = translator(lang)(p.type);
  const beds = p.type !== 'Terrain' && p.bedrooms ? p.bedrooms : 0;
  const what = !beds ? type : lang === 'en' ? `${beds}-bedroom ${type.toLowerCase()}` : `${type} ${beds} chambre${beds > 1 ? 's' : ''}`;
  return [what, areaName(p)].filter(Boolean).join(', ');
}

export const listingPrice = (p: Pick<MicropageListing, 'price' | 'transaction'>, currency: string, lang: Lang = 'fr'): string =>
  formatPrice(p.price, currency, lang) + (p.transaction === 'Location' ? translator(lang)(' / mois') : '');

export type Fact = { icon: 'type' | 'size' | 'rooms' | 'bed' | 'bath'; label: string; value: string };
export function listingFacts(p: MicropageListing, unit: 'm²' | 'ft²', lang: Lang = 'fr'): Fact[] {
  const tr = translator(lang);
  const facts: Fact[] = [{ icon: 'type', label: tr('Type'), value: tr(p.type) }];
  if (p.surface) facts.push({ icon: 'size', label: tr('Surface'), value: formatSurface(p.surface, unit, lang) });
  if (p.rooms) facts.push({ icon: 'rooms', label: tr('Pièces'), value: String(p.rooms) });
  if (p.bedrooms && p.type !== 'Terrain') facts.push({ icon: 'bed', label: tr('Chambres'), value: String(p.bedrooms) });
  if (p.baths && p.type !== 'Terrain') facts.push({ icon: 'bath', label: tr('Salles de bain'), value: String(p.baths) });
  return facts;
}

export const phoneLink = (value: string) => {
  const digits = value.replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
  return digits.replace('+', '').length >= 6 ? `tel:${digits}` : '';
};
/** wa.me needs the international number, digits only. */
export const whatsappLink = (value: string) => {
  const digits = value.replace(/\D/g, '').replace(/^00/, '');
  return digits.length >= 8 && !digits.startsWith('0') ? `https://wa.me/${digits}` : '';
};

const vcardText = (value: string) => value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
export function vcard(content: MicropageContent, url: string, lang: Lang = 'fr'): string {
  const parts = content.name.trim().split(/\s+/);
  const last = parts.length > 1 ? parts.pop()! : '';
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `N:${vcardText(last)};${vcardText(parts.join(' '))};;;`, `FN:${vcardText(content.name)}`, `TITLE:${translator(lang)('Agent immobilier')}`];
  if (phoneLink(content.phone)) lines.push(`TEL;TYPE=CELL,VOICE:${phoneLink(content.phone).slice(4)}`);
  if (content.email) lines.push(`EMAIL;TYPE=INTERNET:${vcardText(content.email)}`);
  lines.push(`URL:${url}`, 'END:VCARD');
  return lines.join('\r\n') + '\r\n';
}
