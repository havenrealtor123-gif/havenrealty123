// HAVEN MLS Connect: the shapes shared by every provider. Nothing here knows
// Flexmls; a new provider only has to return NormalizedListing.
import type { Criteria } from '../../core/listing-search';

export type MlsConfig = {
  id: string;
  provider_id: string;
  name: string;
  mode: 'disabled' | 'demo' | 'live';
  adapter: 'spark' | 'reso';
  auth_method: 'oidc' | 'token';
  api_role: 'private' | 'idx' | 'vow';
  client_id: string;
  site_origin: string;
  replication: boolean;
  shared_catalog: boolean;
  currency: string;
  mapping: Mapping;
  tenants: string[];
  own_minutes: number;
  saved_minutes: number;
  reconcile_hours: number;
  quota: number;
  allow_publication: boolean;
  allow_idx_search: boolean;
  allow_ai: boolean;
  /** Search engines may index the pages that show MLS listings. */
  allow_indexing: boolean;
  license_reference: string;
  license_until: string | null;
  capabilities: Capabilities;
  demo: DemoState;
  tested_at: string | null;
  test_message: string;
  suspended: boolean;
};

/** Codes that differ from one MLS to the next, entered by the administrator. */
export type Mapping = { rental?: string[]; land?: string[]; statuses?: Partial<Record<MlsStatus, string[]>>; types?: Record<string, string[]> };
export type MlsStatus = 'Actif' | 'Sous contrat' | 'Vendu';

/** What the MLS itself announces; optional filters rely on it. */
export type Capabilities = {
  fields?: Record<string, string>; // searchable field -> type
  /** Usual search fields this MLS explicitly closes. */
  closed?: string[];
  mlsId?: string;
  mlsName?: string;
  disclaimer?: string;
  logo?: string;
  /** Some MLS give a text instead of a picture. */
  logoText?: string;
  /** Fields the MLS wants on a card and on a listing page. */
  summary?: string[];
  detail?: string[];
  readAt?: string;
};

export type DemoFailure = '' | 'down' | 'quota' | 'expired' | 'permission' | 'invalid';
export type DemoState = { failure?: DemoFailure; price?: number; fresh?: number; removed?: number; at?: string };

export type MlsConnection = {
  id: string;
  config_id: string;
  tenant_id: string;
  user_id: string;
  status: 'active' | 'expired' | 'error';
  account_id: string;
  account_name: string;
  mls_id: string;
  mls_name: string;
  auto_sync: boolean;
  cursor_at: string | null;
  last_sync_at: string | null;
  last_reconcile_at: string | null;
  last_error: string;
  token_expires_at: string | null;
};

export type Photo = { url: string; thumb: string };
export type Logo = { url: string; text: string };

/** A listing in HAVEN's words. Confidential fields are never copied into it. */
export type NormalizedListing = {
  key: string;
  mlsId: string;
  number: string;
  status: string;
  /** null when the MLS or the seller hides it. */
  address: string | null;
  city: string;
  state: string;
  zip: string;
  neighborhood: string;
  type: string;
  transaction: 'Vente' | 'Location';
  price: number;
  squareFeet: number | null;
  bedrooms: number | null;
  baths: number | null;
  yearBuilt: number | null;
  description: string;
  features: string[];
  latitude: number | null;
  longitude: number | null;
  photos: Photo[];
  office: string;
  officePhone: string;
  officeEmail: string;
  agent: string;
  modifiedAt: string | null;
  /** What the MLS wants displayed with this listing, by field name. */
  required?: Record<string, string>;
  logo?: Logo | null;
  /** The MLS counts this copy as a full listing, whatever HAVEN draws with it. */
  full?: boolean;
};

export type MarketQuery = Criteria & { status?: MlsStatus | ''; number?: string; state?: string; yearMin?: number | null };
export type Page = { items: NormalizedListing[]; total: number };
export type Tokens = { access: string; refresh: string; expiresAt: string | null; idToken?: string };
export type Account = { id: string; name: string; mlsId: string; mlsName: string };

/** Data side of a provider. Adding Matrix or Paragon means writing one of these. */
export interface MlsAdapter {
  account(token: string): Promise<Account>;
  capabilities(token: string): Promise<Capabilities>;
  /** Criteria this MLS cannot apply; a search that uses one must say so. */
  unsupported(query: MarketQuery): string[];
  search(token: string, query: MarketQuery, options: { skip: number; limit: number; exclude?: string[]; since?: string }): Promise<Page>;
  /** The agent's own listings changed between two instants, oldest first. */
  mine(token: string, account: string, window: { from: string; to: string; page: number }): Promise<Page>;
  get(token: string, key: string): Promise<NormalizedListing | null>;
  pageSize: number;
}

export type ErrorKind = 'expired' | 'auth' | 'permission' | 'quota' | 'unavailable' | 'invalid' | 'unsupported' | 'config' | 'busy';
const TEXTS: Record<ErrorKind, string> = {
  expired: 'La connexion Flexmls a expiré. Reconnectez votre compte.',
  auth: 'Flexmls a refusé l’accès. Reconnectez votre compte.',
  permission: 'Votre licence MLS ne permet pas cette action.',
  quota: 'La limite de requêtes du MLS est atteinte. Réessayez dans quelques minutes.',
  unavailable: 'Le MLS est momentanément indisponible. Vos biens HAVEN restent accessibles.',
  invalid: 'Le MLS a renvoyé une réponse inattendue. L’administrateur en est informé.',
  unsupported: 'Ce MLS ne permet pas cette recherche.',
  busy: 'Trop de recherches en peu de temps. Réessayez dans quelques minutes.',
  config: 'L’intégration MLS n’est pas entièrement configurée. Contactez l’administrateur HAVEN.',
};
/** `message` is safe to show; `detail` goes to the administrators' journal only. */
export class MlsError extends Error {
  kind: ErrorKind;
  detail: string;
  retryAfter: number;
  constructor(kind: ErrorKind, detail = '', retryAfter = 0) {
    super(TEXTS[kind]);
    this.kind = kind;
    this.detail = detail.slice(0, 300);
    this.retryAfter = retryAfter;
  }
}
