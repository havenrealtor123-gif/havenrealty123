// The signed-in agent's side: which modules, which MLS, which connection.
import { createAdminClient } from '../supabase/admin';
import { createClient } from '../supabase/server';
import { localeFrom, type AgentLocale } from '../ui/format';
import { digest } from './crypto';
import { features, type Db, type Features } from './flags';
import { clientFor, clientSecret, licensed, log, readSecret, rows, usable } from './server';
import { revokeToken } from './oidc';
import type { MlsConfig, MlsConnection } from './types';

export type MlsLink = { config: MlsConfig; connection: MlsConnection | null };
export type AgentMls = {
  db: Db; tenant: string; userId: string; canEdit: boolean; features: Features; locale: AgentLocale;
  links: MlsLink[];
  /** The connection the Explorer uses. */
  active: { config: MlsConfig; connection: MlsConnection } | null;
};

/** null without a session. Every id used later comes from here, never from the browser. */
export async function getAgentMls(): Promise<AgentMls | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: tenant } = await supabase.rpc('haven_active_workspace');
  if (typeof tenant !== 'string') return null;
  const db = createAdminClient();
  const open = await features(db, tenant);
  const [edit, profile] = await Promise.all([
    supabase.rpc('haven_access', { target: tenant, edit: true }),
    db.rpc('haven_public_locale', { target: tenant }),
  ]);
  const place = profile.data as { currency?: string; country?: string } | null;
  const base = { db, tenant, userId: user.id, canEdit: edit.data === true, features: open, locale: localeFrom(place?.currency, place?.country) };
  if (!open.mls_connect) return { ...base, links: [], active: null };
  const [configs, connections] = await Promise.all([
    db.from('mls_configs').select('*').order('created_at'),
    db.from('mls_connections').select('*').eq('tenant_id', tenant).eq('user_id', user.id),
  ]);
  const mine = rows<MlsConnection[]>(connections);
  const links = rows<MlsConfig[]>(configs).filter((config) => usable(config, tenant))
    .map((config): MlsLink => ({ config, connection: mine.find((c) => c.config_id === config.id) ?? null }));
  const ready = links.filter((link): link is { config: MlsConfig; connection: MlsConnection } => link.connection?.status === 'active');
  return { ...base, links, active: ready.find((link) => link.config.api_role !== 'idx') ?? ready[0] ?? null };
}

/** Prices are stored as numbers in the agent's currency: another currency would make them false. */
export const currencyMatches = (config: MlsConfig, locale: AgentLocale) => config.currency === locale.currency;
export const canPublish = (config: MlsConfig) => config.api_role === 'idx' && config.allow_publication && licensed(config);

export async function disconnect(db: Db, config: MlsConfig, connection: MlsConnection, actor: string): Promise<void> {
  if (config.auth_method === 'oidc') {
    try {
      const tokens = JSON.parse(await readSecret(db, { connection_id: connection.id }, 'tokens') || '{}') as { refresh?: string; access?: string };
      const revoked = await revokeToken(clientFor(db, config), config, await clientSecret(db, config), tokens.refresh || tokens.access || '');
      if (!revoked) await log(db, { config_id: config.id, level: 'warning', event: 'auth.revoke', message: 'Révocation non confirmée par Flexmls ; jetons supprimés de HAVEN.' });
    } catch { /* The local copy is deleted below in any case. */ }
  }
  rows(await db.rpc('mls_disconnect', { connection: connection.id }));
  await log(db, { config_id: config.id, actor, event: 'agent.disconnect', message: `Connexion ${digest(connection.id).slice(0, 8)} supprimée` });
}
