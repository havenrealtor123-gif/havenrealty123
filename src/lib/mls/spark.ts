// Spark API adapter (Flexmls). Sources, all under https://sparkplatform.com/docs/ :
//   api_services/listings, api_services/listings/photos, api_services/my_account,
//   api_services/system_info, api_services/standard_fields,
//   api_services/listings/listing_search_parameters (map outline),
//   supporting_documentation/search_and_paging_syntax, supporting_documentation/replication
import { request, type Client } from './http';
import type { Account, Capabilities, Logo, MarketQuery, MlsAdapter, MlsConfig, NormalizedListing, Page } from './types';
import { MlsError } from './types';

type Fields = Record<string, unknown>;
type Raw = { Id?: string; StandardFields?: Fields; DisplayCompliance?: { View?: string; IDXLogo?: unknown; IDXLogoSmall?: unknown } };
type Envelope = { D?: { Results?: unknown[]; Pagination?: { TotalRows?: number } } } | null;

/** Values are always quoted and escaped: a visitor's text can never become an operator. */
export const quote = (value: string) => `'${value.replace(/[\u0000-\u001f]/g, ' ').replace(/[\\'*?]/g, (c) => `\\${c}`)}'`;
const like = (value: string, before = '', after = '*') => `'${before}${quote(value).slice(1, -1)}${after}'`;
const either = (parts: string[]) => (parts.length > 1 ? `(${parts.join(' Or ')})` : parts[0]);

const SUBTYPES: Record<string, string[]> = { Maison: ['Single Family'], Condo: ['Condo'], Townhouse: ['Townho'], Appartement: ['Apartment'], Villa: ['Villa'] };
export const STATUS_CODES = { Actif: ['Active'], 'Sous contrat': ['Pending'], Vendu: ['Closed'] };

// Field names vary with the MLS: these are used only when the MLS announces them
// as searchable (GET /v1/standardfields), never assumed: a filter on an unknown field
// is silently dropped by Spark, and the answer would be wrong.
const OPTIONAL: Record<string, string[]> = {
  piscine: ['PoolPrivateYN', 'PoolYN'], garage: ['GarageYN', 'GarageSpaces'], 'bord-eau': ['WaterfrontYN'],
  neuf: ['NewConstructionYN'], cheminee: ['FireplaceYN'],
};
/** Fields found nearly everywhere: used unless the MLS says they cannot be searched. */
const USUAL: Record<string, string> = { surface: 'BuildingAreaTotal', bains: 'BathsTotal', chambres: 'BedsTotal', annee: 'YearBuilt', etat: 'StateOrProvince', type: 'PropertySubType' };
const AREA = 'SubdivisionName';
const closed = (config: MlsConfig, field: string) => Boolean(config.capabilities.closed?.includes(field));
const optionalField = (config: MlsConfig, code: string) => OPTIONAL[code]?.find((name) => config.capabilities.fields?.[name]);

/** Criteria this configuration cannot send to the MLS. */
export function unsupportedCriteria(query: MarketQuery, config: MlsConfig): string[] {
  const out: string[] = query.features.filter((code) => !optionalField(config, code)).map((code) => `equip:${code}`);
  if (query.transaction === 'Location' && !config.mapping.rental?.length) out.push('location');
  if (query.type === 'Terrain' && !config.mapping.land?.length) out.push('terrain');
  const used: Record<string, unknown> = { surface: query.surface, bains: query.baths, chambres: query.beds, annee: query.yearMin, etat: query.state, type: query.type && query.type !== 'Terrain' };
  for (const [name, field] of Object.entries(USUAL)) if (used[name] && closed(config, field)) out.push(name);
  // "Polygons whose longitude span over 90 degrees will be ignored": the whole MLS would come back.
  const across = query.zone.map(([, lng]) => lng);
  if (across.length && Math.max(...across) - Math.min(...across) > 90) out.push('zone');
  return out;
}

const MOST_EXCLUDED = 200; // beyond, the address of the request becomes too long
export function buildFilter(query: MarketQuery, config: MlsConfig, extra: { exclude?: string[]; since?: string } = {}): string {
  const { rental = [], land = [], types = {} } = config.mapping;
  const statuses = { ...STATUS_CODES, ...config.mapping.statuses };
  const and: string[] = [];
  const oneOf = (field: string, values: string[]) => and.push(either(values.map((value) => `${field} Eq ${quote(value)}`)));
  oneOf('MlsStatus', query.status ? statuses[query.status] : [...statuses.Actif, ...statuses['Sous contrat']]);
  if (query.transaction === 'Location') oneOf('PropertyType', rental);
  if (query.transaction === 'Vente') for (const code of rental) and.push(`PropertyType Ne ${quote(code)}`);
  if (query.type === 'Terrain') oneOf('PropertyType', land);
  else if (query.type) and.push(either((types[query.type] ?? SUBTYPES[query.type] ?? [query.type]).map((name) => `PropertySubType Eq ${like(name, '*')}`)));
  if (query.min !== null) and.push(`ListPrice Ge ${decimal(query.min)}`);
  if (query.max !== null) and.push(`ListPrice Le ${decimal(query.max)}`);
  if (query.beds) and.push(`BedsTotal Ge ${Math.trunc(query.beds)}`);
  if (query.baths) and.push(`BathsTotal Ge ${decimal(query.baths)}`);
  if (query.surface) and.push(`BuildingAreaTotal Ge ${decimal(query.surface)}`);
  if (query.yearMin) and.push(`YearBuilt Ge ${Math.trunc(query.yearMin)}`);
  if (query.state) and.push(`StateOrProvince Eq ${quote(query.state)}`);
  if (query.number) and.push(`ListingId Eq ${quote(query.number)}`);
  for (const code of query.features) {
    const field = optionalField(config, code);
    if (field) and.push(field === 'GarageSpaces' ? `${field} Ge 1` : `${field} Eq true`);
  }
  const place = query.place.trim();
  if (/^\d{5}$/.test(place)) and.push(`PostalCode Eq ${quote(place)}`);
  else if (/^\d+\s+\S/.test(place)) and.push(`StreetAddress Eq ${quote(place)}`); // smart search, takes no wildcard
  else if (place) and.push(either([`City Eq ${like(place)}`, ...(config.capabilities.fields?.[AREA] !== undefined ? [`${AREA} Eq ${like(place, '*')}`] : [])]));
  // Location shapes: api_services/listings/listing_search_parameters (latitude first).
  if (query.zone.length) and.push(`Location Eq polygon('${query.zone.map((point) => point.map((n) => n.toFixed(5)).join(' ')).join(',')}')`);
  // One condition with a list of values (supporting_documentation/sparkql_grammar, "Literal List").
  if (extra.exclude?.length) and.push(`ListingId Ne ${extra.exclude.slice(0, MOST_EXCLUDED).map(quote).join(',')}`);
  // Always two bounds: a one-sided filter "can cause errors" (replication guide).
  if (extra.since) and.push(`ModificationTimestamp Bt ${instant(extra.since)},${instant(new Date().toISOString())}`);
  return and.join(' And ');
}
/** SparkQL decimals carry a decimal point. */
const decimal = (value: number) => value.toFixed(2);
export const instant = (iso: string) => new Date(iso).toISOString().replace(/\.\d{3}Z$/, 'Z');

const SORT: Record<string, string> = { recents: '-ModificationTimestamp', 'prix-asc': '+ListPrice', 'prix-desc': '-ListPrice', surface: '-BuildingAreaTotal' };

// ---- Reading a listing -----------------------------------------------------
/** Fields the key may not see arrive as "********". */
const hidden = (value: unknown) => typeof value === 'string' && /^\*+$/.test(value.trim());
const text = (value: unknown) => (typeof value === 'string' && !hidden(value) ? value.trim() : typeof value === 'number' ? String(value) : '');
const number = (value: unknown) => { if (value === null || value === undefined || value === '' || hidden(value)) return null; const n = Number(value); return Number.isFinite(n) ? n : null; };
const whole = (value: unknown) => { const n = number(value); return n === null || n < 0 ? null : Math.round(n); };
/** Only secure pictures (or HAVEN's own, in the demo) reach a page. */
const picture = (value: unknown) => {
  const url = typeof value === 'string' ? value.trim().replace(/^http:\/\//i, 'https://') : ''; // FBS still writes some addresses in http
  return /^(https:\/\/|\/assets\/)/.test(url) ? url : '';
};
/** { LogoUri, Type: 'Uri' | 'Text' } on a listing, a plain address in the MLS settings. */
function logoOf(...found: unknown[]): Logo | null {
  for (const item of found) {
    const { LogoUri, Uri, Type } = (typeof item === 'object' && item ? item : { LogoUri: item }) as Fields;
    const value = LogoUri ?? Uri, url = Type === 'Text' ? '' : picture(value);
    if (url) return { url, text: '' };
    if (Type === 'Text' && text(value)) return { url: '', text: text(value).slice(0, 120) };
  }
  return null;
}
const names = (value: unknown) => (Array.isArray(value) ? value.filter((name): name is string => typeof name === 'string' && /^\w{1,60}$/.test(name)).slice(0, 30) : []);
/** Nothing confidential is ever copied, even if a list named it by mistake. */
const CONFIDENTIAL = /private|confidential|lockbox|showing|owner|compensation/i;
const truthy = (value: unknown) => value === true || value === 1 || (typeof value === 'object' && value !== null && Object.values(value).some((v) => v === true));

export function statusOf(value: string): string {
  if (/coming/i.test(value)) return 'Brouillon';
  if (/pending|contingent|contract|escrow|option/i.test(value)) return 'Sous contrat';
  if (/closed|sold/i.test(value)) return 'Vendu';
  if (/leased|rented/i.test(value)) return 'Loué';
  if (/^active/i.test(value)) return 'Actif';
  return 'Archivé'; // withdrawn, expired, cancelled, hold…: never shown to visitors
}
export function typeOf(subtype: string): string {
  if (/land|lot|acreage/i.test(subtype)) return 'Terrain';
  if (/townho/i.test(subtype)) return 'Townhouse';
  if (/condo/i.test(subtype)) return 'Condo';
  if (/apartment|multi|flat/i.test(subtype)) return 'Appartement';
  if (/villa/i.test(subtype)) return 'Villa';
  return 'Maison';
}

export function readListing(raw: Raw, config: MlsConfig): NormalizedListing | null {
  const f = raw.StandardFields ?? {};
  const key = text(f.ListingKey) || text(raw.Id);
  const price = number(f.ListPrice);
  if (!key || price === null || price < 0 || !text(f.City)) return null;
  const code = text(f.PropertyType);
  const rental = Boolean(config.mapping.rental?.includes(code)) || /rent|lease/i.test(code);
  const status = Object.entries(config.mapping.statuses ?? {}).find(([, codes]) => codes?.includes(text(f.MlsStatus)))?.[0] ?? statusOf(text(f.MlsStatus));
  const street = text(f.UnparsedFirstLineAddress)
    || ['StreetNumber', 'StreetDirPrefix', 'StreetName', 'StreetSuffix', 'StreetDirSuffix', 'StreetAdditionalInfo'].map((name) => text(f[name])).filter(Boolean).join(' ');
  const photos = (Array.isArray(f.Photos) ? f.Photos as Fields[] : []).filter((p) => p.Privacy !== 'Private')
    .sort((a, b) => Number(b.Primary === true) - Number(a.Primary === true))
    .map((p) => ({ url: picture(p.Uri1280) || picture(p.Uri1024) || picture(p.UriLarge), thumb: picture(p.Uri640) || picture(p.Uri800) || picture(p.Uri300) }))
    .filter((p) => p.url).slice(0, 40);
  const latitude = number(f.Latitude), longitude = number(f.Longitude);
  const placed = street && latitude !== null && longitude !== null && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 && (latitude !== 0 || longitude !== 0);
  const flag = (code_: string) => (OPTIONAL[code_] ?? []).some((name) => truthy(f[name]) || (name === 'GarageSpaces' && (number(f[name]) ?? 0) > 0));
  const area = number(f.BuildingAreaTotal);
  const { summary = [], detail = [] } = config.capabilities;
  const required = Object.fromEntries([...new Set([...summary, ...detail])].filter((name) => !CONFIDENTIAL.test(name))
    .map((name) => [name, text(typeof f[name] === 'number' ? String(f[name]) : f[name]).slice(0, 300)]).filter(([, value]) => value));
  return {
    key, mlsId: text(f.MlsId) || config.capabilities.mlsId || '', number: text(f.ListingId), status: status === 'Vendu' && rental ? 'Loué' : status,
    address: street || null, city: text(f.City), state: text(f.StateOrProvince), zip: text(f.PostalCode), neighborhood: text(f.SubdivisionName).slice(0, 80),
    type: config.mapping.land?.includes(code) ? 'Terrain' : typeOf(text(f.PropertySubType)), transaction: rental ? 'Location' : 'Vente', price,
    squareFeet: area && area > 0 ? area : null, bedrooms: whole(f.BedsTotal), baths: number(f.BathsTotal), yearBuilt: whole(f.YearBuilt),
    // PublicRemarks only. PrivateRemarks and the like are not even read.
    description: text(f.PublicRemarks).slice(0, 8000),
    features: ['piscine', 'garage', 'bord-eau', 'neuf', 'cheminee'].filter((c) => flag(c) || (c === 'piscine' && truthy(f.PoolFeatures))),
    latitude: placed ? latitude : null, longitude: placed ? longitude : null, photos,
    office: text(f.ListOfficeName), officePhone: text(f.ListOfficePhone), officeEmail: text(f.ListOfficeEmail),
    agent: [text(f.ListAgentFirstName), text(f.ListAgentLastName)].filter(Boolean).join(' '),
    modifiedAt: Number.isNaN(Date.parse(text(f.ModificationTimestamp))) ? null : new Date(text(f.ModificationTimestamp)).toISOString(),
    required, logo: logoOf(raw.DisplayCompliance?.IDXLogoSmall, raw.DisplayCompliance?.IDXLogo), full: raw.DisplayCompliance?.View === 'Detail',
  };
}

// ---- Requests --------------------------------------------------------------
export function sparkAdapter(client: Client, config: MlsConfig): MlsAdapter {
  // A key with the replication right only works on its own host, and conversely.
  const base = config.replication ? 'https://replication.sparkapi.com/v1' : 'https://sparkapi.com/v1';
  const pageSize = config.replication ? 200 : 25;
  const call = (path: string, token: string, query: Record<string, string> = {}) =>
    request(client, `${base}${path}${Object.keys(query).length ? `?${new URLSearchParams(query)}` : ''}`, { token }) as Promise<Envelope>;
  const list = (body: Envelope): Page => {
    const results = body?.D?.Results;
    if (!Array.isArray(results)) throw new MlsError('invalid', 'Liste d’annonces absente');
    const items = results.map((raw) => readListing(raw as Raw, config)).filter((item): item is NormalizedListing => item !== null);
    return { items, total: Number(body?.D?.Pagination?.TotalRows ?? items.length) || 0 };
  };
  return {
    pageSize,
    unsupported: (query) => unsupportedCriteria(query, config),
    async account(token): Promise<Account> {
      const me = (await call('/my/account', token))?.D?.Results?.[0] as Fields | undefined;
      if (!text(me?.Id)) throw new MlsError('invalid', 'Compte introuvable dans la réponse');
      return { id: text(me!.Id), name: text(me!.Name), mlsId: text(me!.MlsId), mlsName: text(me!.Mls) };
    },
    async capabilities(token): Promise<Capabilities> {
      const system = (await call('/system', token))?.D?.Results?.[0] as Fields | undefined;
      const setup = (Array.isArray(system?.Configuration) ? system.Configuration[0] : {}) as Fields;
      const described = (await call('/standardfields', token))?.D?.Results?.[0] as Record<string, { Searchable?: boolean; Type?: string }> | undefined;
      const fields = Object.fromEntries([...Object.values(OPTIONAL).flat(), AREA].filter((name) => described?.[name]?.Searchable).map((name) => [name, described![name].Type ?? '']));
      const logo = logoOf(setup.IdxLogoSmall, setup.IdxLogo);
      // Display rules of this MLS: supporting_documentation/compliance.
      const all = (system?.DisplayCompliance ?? {}) as Record<string, { View?: Record<string, { DisplayCompliance?: unknown }>; DisclaimerTextOnly?: unknown }>;
      const rules = all[text(system?.MlsId)] ?? Object.values(all)[0];
      const notices = [setup.IdxDisclaimerTextOnly, rules?.DisclaimerTextOnly].map(text).filter(Boolean);
      return {
        fields, closed: Object.values(USUAL).filter((name) => described?.[name]?.Searchable === false), mlsId: text(system?.MlsId), mlsName: text(system?.Mls),
        disclaimer: [...new Set(notices)].join(' ').slice(0, 4000), logo: logo?.url ?? '', logoText: logo?.text ?? '',
        summary: names(rules?.View?.Summary?.DisplayCompliance), detail: names(rules?.View?.Detail?.DisplayCompliance), readAt: new Date().toISOString(),
      };
    },
    async search(token, query, { skip, limit, exclude, since }) {
      const missing = unsupportedCriteria(query, config);
      if (missing.length) throw new MlsError('unsupported', missing.join(', '));
      return list(await call('/listings', token, {
        _filter: buildFilter(query, config, { exclude, since }), _orderby: SORT[query.sort] ?? SORT.recents,
        _limit: String(Math.min(limit, pageSize)), _skip: String(skip), _pagination: '1', _expand: 'PrimaryPhoto',
      }));
    },
    mine: async (token, _account, { from, to, page }) => list(await call('/my/listings', token, {
      _filter: `ModificationTimestamp Bt ${instant(from)},${instant(to)}`, _orderby: '+ModificationTimestamp',
      _limit: String(pageSize), _page: String(page), _pagination: '1', _expand: 'Photos',
    })),
    async get(token, key) {
      const body = await call(`/listings/${encodeURIComponent(key)}`, token, { _expand: 'Photos' });
      return body ? list(body).items[0] ?? null : null;
    },
  };
}
