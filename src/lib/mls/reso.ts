// RESO Web API adapter (OData), read only, on the endpoint documented by FBS:
//   https://sparkplatform.com/docs/reso/overview and /docs/reso/request_parameters
// Field names come from the RESO Data Dictionary. Accounts and MLS settings are not
// part of RESO: with the same key, they are read through the Spark API.
// NOT YET TRIED AGAINST A REAL SERVER: see docs/mls/COMPATIBILITY.md.
import { request, type Client } from './http';
import { instant, readListing, sparkAdapter, STATUS_CODES } from './spark';
import { MlsError, type MarketQuery, type MlsAdapter, type MlsConfig, type NormalizedListing, type Page } from './types';

type Fields = Record<string, unknown>;
const text = (value: string) => `'${value.replace(/[\u0000-\u001f]/g, ' ').replace(/'/g, "''")}'`;
const FLAGS: Record<string, string> = { piscine: 'PoolPrivateYN', garage: 'GarageYN', 'bord-eau': 'WaterfrontYN', neuf: 'NewConstructionYN', cheminee: 'FireplaceYN' };
const ORDER: Record<string, string> = { recents: 'ModificationTimestamp desc', 'prix-asc': 'ListPrice asc', 'prix-desc': 'ListPrice desc', surface: 'LivingArea desc' };

/** From RESO names to the ones readListing knows. */
function toSpark(row: Fields): { Id: string; StandardFields: Fields } {
  const media = (Array.isArray(row.Media) ? row.Media as Fields[] : []).filter((m) => typeof m.MediaURL === 'string');
  return {
    Id: String(row.ListingKey ?? ''),
    StandardFields: {
      ...row, UnparsedFirstLineAddress: typeof row.UnparsedAddress === 'string' ? row.UnparsedAddress.split(',')[0] : '',
      MlsStatus: row.MlsStatus ?? row.StandardStatus, MlsId: row.OriginatingSystemID ?? '',
      BedsTotal: row.BedroomsTotal, BathsTotal: row.BathroomsTotalInteger, BuildingAreaTotal: row.LivingArea,
      PoolPrivateYN: row.PoolPrivateYN,
      Photos: media.map((m, i) => ({ Primary: i === 0, Privacy: 'Public', Uri1280: m.MediaURL, Uri640: m.MediaURL })),
    },
  };
}

export function resoFilter(query: MarketQuery, config: MlsConfig, extra: { exclude?: string[]; since?: string } = {}): string {
  const and: string[] = [];
  const oneOf = (field: string, values: string[]) => and.push(`(${values.map((value) => `${field} eq ${text(value)}`).join(' or ')})`);
  const statuses = { ...STATUS_CODES, ...config.mapping.statuses };
  oneOf('MlsStatus', query.status ? statuses[query.status] : [...statuses.Actif, ...statuses['Sous contrat']]);
  if (query.transaction === 'Location') oneOf('PropertyType', config.mapping.rental ?? []);
  if (query.transaction === 'Vente') for (const code of config.mapping.rental ?? []) and.push(`PropertyType ne ${text(code)}`);
  if (query.type === 'Terrain') oneOf('PropertyType', config.mapping.land ?? []);
  else if (query.type) oneOf('PropertySubType', config.mapping.types?.[query.type] ?? []);
  for (const [field, op, value] of [['ListPrice', 'ge', query.min], ['ListPrice', 'le', query.max], ['BedroomsTotal', 'ge', query.beds], ['BathroomsTotalInteger', 'ge', query.baths], ['LivingArea', 'ge', query.surface], ['YearBuilt', 'ge', query.yearMin]] as const) if (value) and.push(`${field} ${op} ${value}`);
  if (query.state) and.push(`StateOrProvince eq ${text(query.state)}`);
  if (query.number) and.push(`ListingId eq ${text(query.number)}`);
  if (query.place) and.push(/^\d{5}$/.test(query.place) ? `PostalCode eq ${text(query.place)}` : `City eq ${text(query.place)}`);
  for (const code of query.features) if (FLAGS[code]) and.push(`${FLAGS[code]} eq true`);
  for (const id of (extra.exclude ?? []).slice(0, 25)) and.push(`ListingId ne ${text(id)}`);
  if (extra.since) and.push(`ModificationTimestamp ge ${instant(extra.since)}`);
  return and.join(' and ');
}

export function resoAdapter(client: Client, config: MlsConfig): MlsAdapter {
  const base = 'https://replication.sparkapi.com/Version/3/Reso/OData/Property';
  const spark = sparkAdapter(client, config);
  const pageSize = config.replication ? 200 : 25;
  const list = async (token: string, query: Record<string, string>): Promise<Page> => {
    const body = await request(client, `${base}?${new URLSearchParams({ $count: 'true', $expand: 'Media', ...query })}`, { token }) as { value?: Fields[]; '@odata.count'?: number } | null;
    if (!Array.isArray(body?.value)) throw new MlsError('invalid', 'Liste RESO absente');
    const items = body.value.map((row) => readListing(toSpark(row), config)).filter((item): item is NormalizedListing => item !== null);
    return { items, total: Number(body['@odata.count'] ?? items.length) };
  };
  const unsupported = (query: MarketQuery) => [
    ...query.features.filter((code) => !FLAGS[code]).map((code) => `equip:${code}`),
    ...(query.transaction === 'Location' && !config.mapping.rental?.length ? ['location'] : []),
    ...(query.type === 'Terrain' ? (config.mapping.land?.length ? [] : ['terrain']) : query.type && !config.mapping.types?.[query.type]?.length ? ['type'] : []),
    ...(query.zone.length ? ['zone'] : []),
  ];
  return {
    pageSize, unsupported, account: spark.account, capabilities: spark.capabilities,
    async search(token, query, { skip, limit, exclude, since }) {
      const missing = unsupported(query);
      if (missing.length) throw new MlsError('unsupported', missing.join(', '));
      return list(token, { $filter: resoFilter(query, config, { exclude, since }), $orderby: ORDER[query.sort] ?? ORDER.recents, $top: String(Math.min(limit, pageSize)), $skip: String(skip) });
    },
    mine: (token, account, { from, to, page }) => list(token, {
      $filter: `ListAgentKey eq ${text(account)} and ModificationTimestamp ge ${instant(from)} and ModificationTimestamp le ${instant(to)}`,
      $orderby: 'ModificationTimestamp asc', $top: String(pageSize), $skip: String((page - 1) * pageSize),
    }),
    get: async (token, key) => (await list(token, { $filter: `ListingKey eq ${text(key)}`, $top: '1' })).items[0] ?? null,
  };
}
