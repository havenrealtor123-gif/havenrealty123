import { createAdminClient } from '../supabase/admin';
import { SEARCH_TYPES, readCriteria } from '../../core/listing-search';
import { features } from './flags';
import { searchMarket, type Link } from './market';
import { licensed, rows, usable } from './server';
import { MlsError, type MlsConfig, type MlsConnection } from './types';

export type MlsForAi = { /** MLS listings must not be sent to the AI provider. */ hidden: boolean; link: Link | null };

/** MLS data goes to the assistant only if the module is on and every MLS in use allows it in writing. */
export async function mlsForAi(tenant: string, user: string): Promise<MlsForAi> {
  const closed: MlsForAi = { hidden: true, link: null };
  try {
    const db = createAdminClient();
    if (!(await features(db, tenant)).mls_ai) return closed;
    const connections = rows<MlsConnection[]>(await db.from('mls_connections').select('*').eq('tenant_id', tenant));
    if (!connections.length) return closed;
    const configs = rows<MlsConfig[]>(await db.from('mls_configs').select('*').in('id', connections.map((c) => c.config_id)));
    if (!configs.length || !configs.every((config) => config.allow_ai && licensed(config) && usable(config, tenant))) return closed;
    const connection = connections.find((c) => c.user_id === user && c.status === 'active');
    const config = configs.find((c) => c.id === connection?.config_id);
    return { hidden: false, link: connection && config ? { config, connection } : null };
  } catch { return closed; }
}

export const MLS_TOOL = {
  name: 'search_mls',
  description: 'Rechercher des annonces actives d’autres agences dans le MLS de l’agent, pour proposer des biens à un lead. Citer le numéro MLS et l’agence. Ne jamais les présenter comme des biens de l’agent.',
  input_schema: {
    type: 'object' as const,
    properties: {
      lieu: { type: 'string', description: 'Ville, quartier ou code postal.' }, transaction: { type: 'string', enum: ['Vente', 'Location'] }, type: { type: 'string', enum: SEARCH_TYPES },
      prix_min: { type: 'number' }, prix_max: { type: 'number' }, chambres: { type: 'number', description: 'Minimum, de 1 à 5.' }, bains: { type: 'number', description: 'Minimum, de 1 à 5.' },
    },
    additionalProperties: false,
  },
};

export async function runMlsTool(input: Record<string, unknown>, mls: MlsForAi): Promise<unknown> {
  if (mls.hidden || !mls.link) return { erreur: 'La recherche MLS n’est pas autorisée pour l’assistant.' };
  const criteria = readCriteria(Object.fromEntries(Object.entries(input).map(([key, value]) => [key, String(value ?? '')])));
  try {
    const { items, total } = await searchMarket(createAdminClient(), mls.link, criteria, { skip: 0, limit: 10 });
    return { total, demonstration: mls.link.config.mode === 'demo', annonces: items.map((l) => ({ numero_mls: l.number, adresse: l.address, ville: l.city, type: l.type, transaction: l.transaction, statut: l.status, prix: l.price, devise: mls.link!.config.currency, pieds_carres: l.squareFeet, chambres: l.bedrooms, bains: l.baths, agence: l.office })) };
  } catch (error) { return { erreur: error instanceof MlsError ? error.message : 'Recherche MLS impossible.' }; }
}
