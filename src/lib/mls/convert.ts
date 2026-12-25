import type { AgentLocale } from '../ui/format';
import { digest } from './crypto';
import type { MlsConfig, NormalizedListing } from './types';

const SQFT = 10.7639;
/** Square feet to the unit the agent works in. */
export const fromSquareFeet = (value: number | null, unit: AgentLocale['unit']) => (value === null ? null : unit === 'm²' ? Math.round(value / SQFT) : Math.round(value));
export const toSquareFeet = (value: number, metric: boolean) => (metric ? Math.round(value * SQFT) : value);
export const HIDDEN_ADDRESS = 'Adresse non communiquée';

/** Same listing, same id: a sync can be repeated without ever creating a duplicate. */
export const propertyId = (config: MlsConfig, listing: Pick<NormalizedListing, 'mlsId' | 'key'>) =>
  `mls-${digest([config.provider_id, config.mode, listing.mlsId, listing.key].join('|')).slice(0, 24)}`;
export const isMlsId = (id: string) => /^mls-[0-9a-f]{24}$/.test(id);

/** What stays with a synchronised listing: photos, attribution. Nothing confidential. */
export type MlsData = { photos: NormalizedListing['photos']; office: string; officePhone: string; officeEmail: string; agent: string; yearBuilt: number | null } & Pick<NormalizedListing, 'required' | 'logo'>;

/** One element of mls_apply_listings. */
export function toItem(l: NormalizedListing, config: MlsConfig, unit: AgentLocale['unit']) {
  const data: MlsData = { photos: l.photos, office: l.office, officePhone: l.officePhone, officeEmail: l.officeEmail, agent: l.agent, yearBuilt: l.yearBuilt, required: l.required, logo: l.logo };
  return {
    id: propertyId(config, l), key: l.key, mls_id: l.mlsId, number: l.number, status: l.status, address: l.address ?? HIDDEN_ADDRESS,
    city: l.city, state: l.state, zip: l.zip, neighborhood: l.neighborhood, type: l.type, transaction: l.transaction, price: l.price,
    surface: fromSquareFeet(l.squareFeet, unit), bedrooms: l.bedrooms, baths: l.baths, description: l.description, features: l.features,
    location_mode: l.address ? 'exact' : 'area', latitude: l.latitude, longitude: l.longitude, modified_at: l.modifiedAt, data,
  };
}
