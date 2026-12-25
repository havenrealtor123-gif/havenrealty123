// Searches in the whole MLS, on demand. Nothing is written to the database: results
// only stay in memory for a few minutes, to spare the request allowance.
import { fold, type MicropageListing } from '../../core/micropage';
import { searchListings, writeCriteria, type Criteria } from '../../core/listing-search';
import type { Lang } from '../../core/i18n';
import { localeFrom, type AgentLocale } from '../ui/format';
import { fromSquareFeet, isMlsId, toSquareFeet, type MlsData } from './convert';
import { features, type Db, type Features } from './flags';
import { callMls, currencyMatches, licensed, rows, usable } from './server';
import { MlsError, type MarketQuery, type MlsConfig, type Logo, type MlsConnection, type NormalizedListing, type Page } from './types';

/** `visitor`: fingerprint of the person on the public site, for whom requests are counted. */
export type Link = { config: MlsConfig; connection: MlsConnection; visitor?: string };
const KEEP = 5 * 60_000, MOST = 300;
const memory = new Map<string, { at: number; value: Promise<unknown> }>();
function remember<T>(key: string, work: () => Promise<T>): Promise<T> {
  const known = memory.get(key);
  if (known && Date.now() - known.at < KEEP) return known.value as Promise<T>;
  if (memory.size >= MOST) memory.delete(memory.keys().next().value!);
  const value = work();
  memory.set(key, { at: Date.now(), value });
  value.catch(() => memory.delete(key)); // an error is not an answer
  return value;
}
/** Answers depend on the account and on the configuration as it is now. */
const scope = ({ config, connection }: Link) => `${connection.id}|${JSON.stringify([config.mode, config.demo, config.mapping, config.api_role, config.capabilities.readAt])}`;

export const searchMarket = (db: Db, link: Link, query: MarketQuery, options: { skip: number; limit: number; exclude?: string[]; since?: string }): Promise<Page> =>
  remember(`${scope(link)}|${JSON.stringify([query, options])}`, () => callMls(db, link.config, link.connection, (adapter, token) => adapter.search(token, query, options), link.visitor));
export const getMarketListing = (db: Db, link: Link, key: string): Promise<NormalizedListing | null> =>
  remember(`${scope(link)}|get|${key}`, () => callMls(db, link.config, link.connection, (adapter, token) => adapter.get(token, key), link.visitor));

// ---- Public site -------------------------------------------------------------
/** standard: the agent's listings. idx: theirs, then the MLS (hybrid). idx_only: the MLS alone. */
export type SiteMode = 'standard' | 'idx' | 'idx_only';
export type SiteSettings = { site_mode: SiteMode; search_form: boolean; alerts: boolean; auto_publish: boolean };
export const DEFAULT_SETTINGS: SiteSettings = { site_mode: 'standard', search_form: true, alerts: true, auto_publish: false };
export type SiteSearch = { features: Features; settings: SiteSettings; search: boolean; alerts: boolean; idx: Link | null; /** Results come from the MLS alone. */ only: boolean };

/** Rights of a site right now, read again at every visit. */
export async function siteSearch(db: Db, tenant: string, visitor = ''): Promise<SiteSearch> {
  const open = await features(db, tenant);
  const off: SiteSearch = { features: open, settings: DEFAULT_SETTINGS, search: false, alerts: false, idx: null, only: false };
  if (!open.property_search && !open.smart_matching && !open.mls_connect) return off;
  const { data } = await db.from('mls_site_settings').select('site_mode, search_form, alerts, auto_publish').eq('tenant_id', tenant).maybeSingle();
  const settings = { ...DEFAULT_SETTINGS, ...(data as Partial<SiteSettings> | null) };
  const search = open.property_search && settings.search_form;
  const idx = search && open.idx_connect && settings.site_mode !== 'standard' ? await idxLink(db, tenant) : null;
  return {
    features: open, settings, search, alerts: search && open.smart_matching && settings.alerts,
    // Without a valid right, the site falls back to the agent's own listings.
    idx: idx && { ...idx, visitor }, only: Boolean(idx) && settings.site_mode === 'idx_only',
  };
}

/** A connection whose licence lets visitors search the MLS. */
export async function idxLink(db: Db, tenant: string): Promise<Link | null> {
  const [configs, connections, place] = await Promise.all([
    db.from('mls_configs').select('*').eq('api_role', 'idx').eq('allow_idx_search', true),
    db.from('mls_connections').select('*').eq('tenant_id', tenant).eq('status', 'active').order('created_at'),
    db.rpc('haven_public_locale', { target: tenant }),
  ]);
  const profile = place.data as { currency?: string; country?: string } | null;
  const locale = localeFrom(profile?.currency, profile?.country);
  for (const connection of (connections.data ?? []) as MlsConnection[]) {
    const config = ((configs.data ?? []) as MlsConfig[]).find((c) => c.id === connection.config_id);
    if (config && usable(config, tenant) && licensed(config) && currencyMatches(config, locale)) return { config, connection };
  }
  return null;
}

/** Mandatory notices of the synchronised listings shown on a page, by listing id. */
export type Notice = {
  number: string; office: string; officePhone: string; officeEmail: string; agent: string; mls: string; disclaimer: string; demo: boolean;
  /** Last change in the MLS, and last time HAVEN read the listing. */
  modified: string | null; read: string | null;
  logo: Logo | null; summary: string[]; detail: string[]; required: Record<string, string>; full: boolean;
};
export async function noticesFor(db: Db, tenant: string, ids: string[]): Promise<Map<string, Notice>> {
  const wanted = ids.filter(isMlsId);
  if (!wanted.length) return new Map();
  const found = rows<{ id: string; mls_number: string; mls_modified_at: string | null; mls_seen_at: string; mls_data: Partial<MlsData>; mls_connection_id: string; source: string }[]>(
    await db.from('properties').select('id, mls_number, mls_modified_at, mls_seen_at, mls_data, mls_connection_id, source').eq('tenant_id', tenant).in('id', wanted));
  const connections = rows<{ id: string; config_id: string }[]>(await db.from('mls_connections').select('id, config_id').eq('tenant_id', tenant));
  const configs = rows<MlsConfig[]>(await db.from('mls_configs').select('*').in('id', [...new Set(connections.map((c) => c.config_id))]));
  return new Map(found.map((row) => {
    const config = configs.find((c) => c.id === connections.find((x) => x.id === row.mls_connection_id)?.config_id);
    const { office = '', officePhone = '', officeEmail = '', agent = '', required = {}, logo } = row.mls_data ?? {}, from = source(config);
    return [row.id, { number: row.mls_number, office, officePhone, officeEmail, agent, modified: row.mls_modified_at, read: row.mls_seen_at, ...from, logo: logo ?? from.logo, required, full: false, demo: row.source === 'demo' }];
  }));
}
const source = (config?: MlsConfig) => {
  const { mlsName = '', disclaimer = '', logo = '', logoText = '', summary = [], detail = [] } = config?.capabilities ?? {};
  return { mls: mlsName, disclaimer, logo: logo || logoText ? { url: logo, text: logoText } : null, summary, detail };
};
export const marketNotice = (l: NormalizedListing, config: MlsConfig): Notice => ({
  ...source(config),
  number: l.number, office: l.office, officePhone: l.officePhone, officeEmail: l.officeEmail, agent: l.agent,
  // Read on demand, at most a few minutes ago.
  modified: l.modifiedAt, read: new Date().toISOString(), logo: l.logo ?? source(config).logo, required: l.required ?? {}, full: l.full === true, demo: config.mode === 'demo',
});

/** The micropage draws every listing with the same card: one of the MLS takes the same shape. */
const MARKET = 'mls:';
export const marketKey = (id: string) => (id.startsWith(MARKET) ? id.slice(MARKET.length, MARKET.length + 100) : '');
export const marketId = (key: string) => MARKET + key;
export const asListing = (l: NormalizedListing, unit: AgentLocale['unit']): MicropageListing => ({
  id: marketId(l.key), title: '', address: l.address, city: l.city, neighborhood: l.neighborhood, transaction: l.transaction, type: l.type, price: l.price,
  surface: fromSquareFeet(l.squareFeet, unit), rooms: null, bedrooms: l.bedrooms, baths: l.baths, description: l.description,
  location_mode: 'exact', latitude: l.latitude, longitude: l.longitude, state: l.state, zip: l.address ? l.zip : null, features: l.features,
});
/** A listing of another agency that visitors may see now, or null. */
export async function openListing(db: Db, idx: Link | null, key: string): Promise<NormalizedListing | null> {
  if (!idx || !key) return null;
  try {
    const listing = await getMarketListing(db, idx, key);
    return listing && (listing.status === 'Actif' || listing.status === 'Sous contrat') ? listing : null;
  } catch (error) { if (!(error instanceof MlsError)) throw error; return null; }
}

export type PublicResults = { own: MicropageListing[]; ownTotal: number; market: NormalizedListing[]; total: number; problem: '' | 'unavailable' | 'unsupported' | 'busy' };
export const PROBLEMS: Record<Exclude<PublicResults['problem'], ''>, { with: string; without: string }> = {
  unsupported: { with: 'Le MLS ne connaît pas l’un de ces critères : seuls les biens de votre agent sont affichés.', without: 'Le MLS ne connaît pas l’un de ces critères. Retirez-le pour voir des biens.' },
  unavailable: { with: 'La recherche étendue est momentanément indisponible : seuls les biens de votre agent sont affichés.', without: 'La recherche est momentanément indisponible. Réessayez dans quelques minutes.' },
  busy: { with: 'Vous avez fait beaucoup de recherches : seuls les biens de votre agent sont affichés pour quelques minutes.', without: 'Vous avez fait beaucoup de recherches. Réessayez dans quelques minutes.' },
};
const place = (address: string | null, city: string) => (address ? fold(`${address} ${city}`) : '');

/** The agent's listings first, then the rest of the MLS, in one numbered list without duplicates. */
export async function searchPublic(db: Db, idx: Link | null, listings: MicropageListing[], criteria: Criteria, { locale, lang, page, size, area, only = false }: { /** The MLS alone: the agent's listings come with the others. */ only?: boolean; locale: AgentLocale; lang: Lang; page: number; size: number; /** One of the agent's areas: its listings, and its name for the MLS. */ area?: { name: string; listings: MicropageListing[] } }): Promise<PublicResults> {
  const alongside = !(only && idx);
  const found = alongside ? searchListings(area?.listings ?? listings, criteria, locale.unit, lang) : [];
  const skip = (page - 1) * size, own = found.slice(skip, skip + size);
  const alone: PublicResults = { own, ownTotal: found.length, market: [], total: found.length, problem: '' };
  if (!idx) return alone;
  try {
    const numbers = alongside ? await ownNumbers(db, idx.connection.tenant_id, listings.map((l) => l.id)) : [];
    const { items, total } = await searchMarket(db, idx, toMarket({ ...criteria, place: criteria.place || area?.name || '' }, lang === 'fr'), { skip: Math.max(0, skip - found.length), limit: Math.max(1, size - own.length), exclude: numbers });
    const mine = new Set((alongside ? listings : []).map((l) => place(l.address, l.city)).filter(Boolean));
    const market = own.length === size ? [] : items.filter((l) => !numbers.includes(l.number) && !mine.has(place(l.address, l.city)));
    return { ...alone, market, total: found.length + total };
  } catch (error) {
    if (!(error instanceof MlsError)) throw error;
    return { ...alone, problem: error.kind === 'unsupported' || error.kind === 'busy' ? error.kind : 'unavailable' };
  }
}
export const toMarket = (c: Criteria, metric: boolean): MarketQuery => ({ ...c, surface: c.surface === null ? null : toSquareFeet(c.surface, metric) });
async function ownNumbers(db: Db, tenant: string, ids: string[]): Promise<string[]> {
  const wanted = ids.filter(isMlsId);
  if (!wanted.length) return [];
  return rows<{ mls_number: string | null }[]>(await db.from('properties').select('mls_number').eq('tenant_id', tenant).in('id', wanted)).map((r) => r.mls_number ?? '').filter(Boolean);
}
export const criteriaText = (c: Criteria) => new URLSearchParams(writeCriteria(c)).toString();
