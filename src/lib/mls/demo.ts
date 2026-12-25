// Demonstration server. It answers the HTTP requests of the real Spark adapter with
// invented listings, so that connection, filters, paging, errors and sync go
// through the very same code as in production. Never used outside the 'demo' mode.
import { inZone, type Point } from '../../core/listing-search';
import { digest } from './crypto';
import { MlsError, type DemoFailure, type MlsConfig } from './types';

type Fields = Record<string, unknown>;
type Row = { Id: string; StandardFields: Fields };

const CITIES: [string, string, string, number, number, string[]][] = [
  ['Columbus', 'OH', '432', 39.96, -83.0, ['German Village', 'Clintonville', 'Short North']],
  ['Dublin', 'OH', '430', 40.1, -83.14, ['Muirfield', 'Ballantrae']],
  ['Westerville', 'OH', '430', 40.13, -82.93, ['Uptown', 'Annehurst']],
  ['Miami', 'FL', '331', 25.77, -80.2, ['Brickell', 'Coconut Grove', 'Edgewater']],
  ['Orlando', 'FL', '328', 28.54, -81.38, ['Lake Nona', 'College Park']],
];
const STREETS = ['Maple', 'Oakwood', 'Riverside', 'Harbor', 'Magnolia', 'Summit', 'Linden', 'Prospect'];
const KINDS: [string, string, number][] = [['A', 'Single Family Residence', 480000], ['A', 'Condominium', 330000], ['A', 'Townhouse', 360000], ['R', 'Apartment', 2100], ['L', 'Residential Lot', 140000], ['A', 'Villa', 1150000]];
const PHOTOS = ['villa-jour', 'villa-piscine', 'villa-soir'];
const START = Date.UTC(2026, 10, 1);
const HIDDEN = '********';

/** Codes used by the demonstration; a real MLS has its own. */
export const DEMO_MAPPING = { rental: ['R'], land: ['L'] };

function listing(seed: string, n: number, agent: string, office: string): Row {
  const hash = Number.parseInt(digest(`${seed}:${n}`).slice(0, 8), 16);
  const pick = <T,>(list: T[], shift = 0) => list[Math.floor(hash / 2 ** shift) % list.length];
  const [city, state, zip, lat, lng, areas] = pick(CITIES);
  const [type, subtype, base] = pick(KINDS, 4);
  const land = type === 'L', key = digest(`key:${seed}:${n}`).slice(0, 26);
  const beds = land ? null : 1 + (hash % 5);
  const masked = !agent.startsWith('demo-') && n % 17 === 0; // the seller hides the address
  const photo = (i: number) => { const url = `/assets/crm/${PHOTOS[(hash + i) % 3]}.webp`; return { Id: `${key}-${i}`, Name: `Photo ${i + 1}`, Primary: i === 0, Privacy: 'Public', Uri300: url, Uri640: url, Uri1280: url }; };
  return {
    Id: key,
    StandardFields: {
      ListingKey: key, ListingId: `DEMO-${digest(seed).slice(0, 4).toUpperCase()}${1000 + n}`, MlsId: 'demo-mls',
      MlsStatus: n % 9 === 5 ? 'Pending' : 'Active', PropertyType: type, PropertySubType: subtype,
      ListPrice: Math.round((base * (0.7 + (hash % 90) / 100)) / 50) * 50, BedsTotal: beds, BathsTotal: land ? null : 1 + (hash % 4),
      BuildingAreaTotal: land ? null : 700 + (hash % 3200), YearBuilt: land ? null : 1950 + (hash % 75),
      StreetNumber: masked ? HIDDEN : String(100 + (hash % 8900)), StreetName: masked ? HIDDEN : pick(STREETS, 3), StreetSuffix: masked ? HIDDEN : 'Street',
      City: city, StateOrProvince: state, PostalCode: zip + String(10 + (hash % 80)), SubdivisionName: pick(areas, 6),
      Latitude: masked ? HIDDEN : lat + ((hash % 900) - 450) / 10000, Longitude: masked ? HIDDEN : lng + (((hash >> 5) % 900) - 450) / 10000,
      PublicRemarks: 'Bien fictif, créé pour la démonstration HAVEN. Aucune annonce réelle ne correspond à cette fiche.',
      PrivateRemarks: 'CONFIDENTIEL: code du portail 4821', PrivateOfficeRemarks: 'CONFIDENTIEL: commission',
      PoolPrivateYN: !land && hash % 3 === 0, GarageYN: !land && hash % 2 === 0, WaterfrontYN: hash % 7 === 0, NewConstructionYN: hash % 6 === 0, FireplaceYN: hash % 4 === 0,
      ListAgentId: agent, ListAgentFirstName: 'Agent', ListAgentLastName: 'Démo', ListOfficeName: office, ListOfficePhone: '(555) 555-0100', ListOfficeEmail: 'bureau@example.com',
      ModificationTimestamp: new Date(START + n * 3_600_000).toISOString(), ListingUpdateTimestamp: new Date(START + n * 3_600_000).toISOString(), Photos: [0, 1, 2, 3].map(photo),
    },
  };
}

/** The whole demonstration MLS, as seen by one agent. */
export function demoListings(config: MlsConfig, agent: string): Row[] {
  const { price = 0, fresh = 0, removed = 0, at } = config.demo;
  const changed = at ?? new Date(START).toISOString();
  const own = Array.from({ length: 14 + fresh }, (_, n) => listing(agent, n, agent, 'Demo Realty (fictif)'));
  own.forEach((row, n) => {
    if (n >= 14) row.StandardFields.ModificationTimestamp = changed;
    if (n < 2 && price) { row.StandardFields.ListPrice = Number(row.StandardFields.ListPrice) - 1000 * price; row.StandardFields.ModificationTimestamp = changed; }
  });
  const market = Array.from({ length: 240 }, (_, n) => listing(`market:${config.id}`, n, `other-${n % 20}`, `Bureau fictif ${1 + (n % 6)}`));
  return [...own.slice(Math.min(removed, 14)), ...market];
}

// ---- SparkQL, limited to what the adapter sends ------------------------------
type Test = (fields: Fields) => boolean;
export function compile(filter: string): Test {
  const tokens = filter.match(/'(?:\\.|[^'\\])*'|[(),]|[^\s(),']+/g) ?? [];
  let at = 0;
  const bad = () => new MlsError('invalid', 'Filtre refusé');
  const next = () => { const token = tokens[at++]; if (token === undefined) throw bad(); return token; };
  const value = (token: string): string | number | boolean | RegExp => {
    if (token.startsWith("'")) {
      const source = token.slice(1, -1).replace(/\\(.)|([*?])|([.+^${}()|[\]])/g, (_, escaped, wild, special) => (escaped ? `\\u${escaped.charCodeAt(0).toString(16).padStart(4, '0')}` : wild ? (wild === '*' ? '.*' : '.') : `\\${special}`));
      return new RegExp(`^${source}$`, 'i');
    }
    if (token === 'true' || token === 'false') return token === 'true';
    if (/^-?\d+(\.\d+)?$/.test(token)) return Number(token);
    if (/^\d{4}-\d\d-\d\dT/.test(token)) return Date.parse(token);
    throw bad();
  };
  const read = (fields: Fields, name: string, like: unknown) => {
    const raw = name === 'StreetAddress' ? [fields.StreetNumber, fields.StreetName, fields.StreetSuffix].join(' ') : fields[name];
    return like instanceof RegExp ? String(raw ?? '') : typeof like === 'number' && name.endsWith('Timestamp') ? Date.parse(String(raw)) : raw;
  };
  const term = (): Test => {
    const name = next();
    if (name === '(') { const inner = chain(); if (next() !== ')') throw bad(); return inner; }
    const op = next();
    if (name === 'Location') {
      if (op !== 'Eq' || next() !== 'polygon' || next() !== '(') throw bad();
      const shape = next().slice(1, -1).split(',').map((pair) => pair.trim().split(' ').map(Number) as Point);
      if (next() !== ')' || shape.length < 3 || shape.flat().some((n) => !Number.isFinite(n))) throw bad();
      return (f) => typeof f.Latitude === 'number' && typeof f.Longitude === 'number' && inZone([f.Latitude, f.Longitude], shape);
    }
    const first = value(next());
    if ((op === 'Eq' || op === 'Ne') && tokens[at] === ',') {
      const list = [first];
      while (tokens[at] === ',') { at++; list.push(value(next())); }
      const any: Test = (f) => list.some((item) => { const v = read(f, name, item); return item instanceof RegExp ? item.test(v as string) : v === item; });
      return op === 'Eq' ? any : (f) => !any(f);
    }
    if (op === 'Bt') { if (next() !== ',') throw bad(); const last = value(next()); return (f) => { const v = read(f, name, first) as number; return v >= (first as number) && v <= (last as number); }; }
    const equal: Test = (f) => { const v = read(f, name, first); return first instanceof RegExp ? first.test(v as string) : v === first; };
    if (op === 'Eq') return equal;
    if (op === 'Ne') return (f) => !equal(f);
    const compare: Record<string, (a: number, b: number) => boolean> = { Ge: (a, b) => a >= b, Gt: (a, b) => a > b, Le: (a, b) => a <= b, Lt: (a, b) => a < b };
    if (!compare[op]) throw bad();
    return (f) => { const v = read(f, name, first); return typeof v === 'number' && compare[op](v, first as number); };
  };
  const chain = (): Test => {
    let test = term();
    while (tokens[at] === 'And' || tokens[at] === 'Or') { const [op, left, right] = [next(), test, term()]; test = op === 'And' ? (f) => left(f) && right(f) : (f) => left(f) || right(f); }
    return test;
  };
  const test = chain();
  if (at !== tokens.length) throw bad();
  return test;
}

const reply = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const refuse = (status: number, Code: number, Message: string, headers = {}) => reply(status, { D: { Success: false, Code, Message } }, headers);
const FAILURES: Record<Exclude<DemoFailure, ''>, () => Response> = {
  down: () => refuse(503, 1515, 'Service temporarily unavailable'),
  quota: () => refuse(429, 1550, 'Over rate limit', { 'retry-after': '60' }),
  expired: () => refuse(401, 1020, 'Session token has expired'),
  permission: () => refuse(403, 1500, 'Service level does not allow this'),
  invalid: () => new Response('<html>oops', { status: 200 }),
};

export function demoFetch(config: MlsConfig): typeof fetch {
  return async (input, init) => {
    const url = new URL(String(input));
    const failure = config.demo.failure;
    if (url.hostname === 'sparkplatform.com') {
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, string>;
      if (url.pathname === '/openid/revoke') return reply(200, {});
      if (failure === 'expired' && body.grant_type === 'refresh_token') return reply(400, { error: 'invalid_grant' });
      const agent = (body.code ?? body.refresh_token ?? '').match(/^demo-[a-z]+\.([a-z0-9-]{4,60})$/)?.[1];
      if (!agent) return reply(400, { error: 'invalid_grant' });
      return reply(200, { access_token: `demo-access.${agent}`, refresh_token: `demo-refresh.${agent}`, expires_in: 86400, token_type: 'Bearer' });
    }
    if (failure) return FAILURES[failure]();
    const agent = new Headers(init?.headers).get('authorization')?.match(/^Bearer demo-access\.([a-z0-9-]+)$/)?.[1];
    if (!agent) return refuse(401, 1000, 'Invalid API key');
    const path = url.pathname.replace(/^\/v1/, ''), q = url.searchParams;
    const results = (Results: unknown[], TotalRows = Results.length) => reply(200, { D: { Success: true, Results, Pagination: { TotalRows } } });
    if (path === '/my/account') return results([{ Id: `demo-${agent}`, Name: 'Agent Démo (fictif)', Mls: 'MLS de démonstration', MlsId: 'demo-mls', UserType: 'Member' }]);
    if (path === '/system') return results([{ Mls: 'MLS de démonstration', MlsId: 'demo-mls', DisplayCompliance: { 'demo-mls': { View: { Summary: { DisplayCompliance: ['ListOfficeName'] }, Detail: { DisplayCompliance: ['ListOfficeName', 'ListOfficePhone', 'ListOfficeEmail', 'ListingUpdateTimestamp'] } } } }, Configuration: [{ IdxLogoSmall: '/assets/crm/villa-jour.webp', IdxDisclaimerTextOnly: 'Démonstration : annonces fictives. En production, le texte officiel du MLS s’affiche ici.' }] }]);
    if (path === '/standardfields') return results([Object.fromEntries(['PoolPrivateYN', 'GarageYN', 'WaterfrontYN', 'NewConstructionYN', 'FireplaceYN', 'SubdivisionName'].map((name) => [name, { Searchable: true, Type: 'Boolean' }]))]);
    const rows = demoListings(config, `demo-${agent}`);
    if (path === '/listings' || path === '/my/listings') {
      let found: Row[];
      try {
        const test = compile(q.get('_filter') ?? '');
        found = rows.filter((row) => (path === '/listings' || row.StandardFields.ListAgentId === `demo-${agent}`) && test(row.StandardFields));
      } catch { return refuse(400, 1040, 'Invalid filter'); }
      const order = q.get('_orderby') ?? '', name = order.slice(1), sign = order[0] === '-' ? -1 : 1;
      if (name) found.sort((a, b) => { const [x, y] = [a, b].map((row) => row.StandardFields[name] as number | string | null ?? 0); return sign * (x < y ? -1 : x > y ? 1 : 0); });
      const limit = Number(q.get('_limit') ?? 10), start = q.has('_skip') ? Number(q.get('_skip')) : (Number(q.get('_page') ?? 1) - 1) * limit;
      return results(found.slice(start, start + limit), found.length);
    }
    const row = rows.find((item) => item.Id === decodeURIComponent(path.replace('/listings/', '')));
    return row ? results([row]) : refuse(404, 404, 'Not found');
  };
}
