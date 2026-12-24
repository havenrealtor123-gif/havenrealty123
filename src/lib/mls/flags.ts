import type { createAdminClient } from '../supabase/admin';

export type Db = ReturnType<typeof createAdminClient>;
export const FLAGS = {
  mls_connect: 'HAVEN MLS Connect', mls_auth: 'Authentification Flexmls', mls_sync: 'Synchronisation MLS', mls_explorer: 'MLS Explorer',
  property_search: 'HAVEN Property Search', idx_connect: 'HAVEN IDX Connect', smart_matching: 'HAVEN Smart Matching', mls_ai: 'Fonctions MLS de l’assistant IA',
} as const;
export type Flag = keyof typeof FLAGS;
export type Features = Record<Flag, boolean>;

/** Modules open to a tenant. Anything unknown, or a database that does not answer, means "off". */
export async function features(db: Db, tenant: string): Promise<Features> {
  const { data } = await db.from('feature_flags').select('key, mode, tenants');
  const rows = (data ?? []) as { key: string; mode: string; tenants: string[] | null }[];
  const open = (key: string) => rows.some((row) => row.key === key && (row.mode === 'on' || (row.mode === 'selected' && Boolean(row.tenants?.includes(tenant)))));
  const out = {} as Features;
  for (const key of Object.keys(FLAGS) as Flag[]) out[key] = open(key);
  // These only make sense on top of MLS Connect. The local search and the alerts do not need it.
  for (const key of ['mls_auth', 'mls_sync', 'mls_explorer', 'idx_connect', 'mls_ai'] as const) out[key] &&= out.mls_connect;
  return out;
}
