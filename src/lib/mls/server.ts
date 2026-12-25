// Server only: configurations, encrypted secrets, tokens and provider calls.
import type { Db } from './flags';
import { decrypt, encrypt } from './crypto';
import { demoFetch } from './demo';
import type { Client } from './http';
import { refreshTokens } from './oidc';
import { resoAdapter } from './reso';
import { sparkAdapter } from './spark';
import { MlsError, type MlsAdapter, type MlsConfig, type MlsConnection, type Tokens } from './types';

/** Database answer, or an error that never reaches a visitor as is. */
export function rows<T>(result: { data: unknown; error: { message: string } | null }): T {
  if (result.error) throw new Error(`Base de données : ${result.error.message}`);
  return result.data as T;
}

export const usable = (config: MlsConfig, tenant: string) =>
  config.mode !== 'disabled' && !config.suspended && (config.tenants.length === 0 || config.tenants.includes(tenant));
/** Prices are stored as numbers in the agent's currency: another currency would make them false. */
export const currencyMatches = (config: Pick<MlsConfig, 'currency'>, locale: { currency: string }) => config.currency === locale.currency;
/** The licence recorded by the administrator is still running. */
export const licensed = (config: MlsConfig) => !config.license_until || config.license_until >= new Date().toISOString().slice(0, 10);

export async function loadConfig(db: Db, id: string): Promise<MlsConfig> {
  const config = rows<MlsConfig | null>(await db.from('mls_configs').select('*').eq('id', id).maybeSingle());
  if (!config) throw new MlsError('config', 'Configuration introuvable');
  return config;
}

/** `visitor`: requests made for the public, counted apart so that agents always keep a share. */
export function clientFor(db: Db, config: MlsConfig, visitor = ''): Client {
  return {
    // No silent fallback: invented listings exist in 'demo' mode only.
    fetch: config.mode === 'demo' ? demoFetch(config) : fetch,
    allow: async () => {
      if (!visitor) return rows<boolean>(await db.rpc('mls_take_quota', { config: config.id })) === true;
      const { data, error } = await db.rpc('mls_take_public_quota', { config: config.id, visitor });
      if (error) throw new MlsError('unavailable', error.message);
      if (data !== 'ok') throw new MlsError('busy', String(data));
      return true;
    },
  };
}
export const adapterFor = (client: Client, config: MlsConfig): MlsAdapter => (config.adapter === 'reso' ? resoAdapter : sparkAdapter)(client, config);

type Owner = { config_id: string } | { connection_id: string };
const contextOf = (owner: Owner, name: string) => `${'config_id' in owner ? `config:${owner.config_id}` : `connection:${owner.connection_id}`}:${name}`;

export async function saveSecret(db: Db, owner: Owner, name: string, value: string): Promise<void> {
  rows(await db.from('mls_secrets').upsert(
    { ...owner, name, ciphertext: encrypt(value, contextOf(owner, name)), updated_at: new Date().toISOString() },
    { onConflict: 'config_id' in owner ? 'config_id,name' : 'connection_id,name' },
  ));
}
export async function readSecret(db: Db, owner: Owner, name: string): Promise<string> {
  const [column, id] = Object.entries(owner)[0];
  const row = rows<{ ciphertext: string } | null>(await db.from('mls_secrets').select('ciphertext').eq(column, id).eq('name', name).maybeSingle());
  return row ? decrypt(row.ciphertext, contextOf(owner, name)) : '';
}
export async function clientSecret(db: Db, config: MlsConfig): Promise<string> {
  if (config.mode === 'demo') return 'demo';
  const secret = await readSecret(db, { config_id: config.id }, 'client_secret');
  if (!secret) throw new MlsError('config', 'Secret client absent');
  return secret;
}

export async function saveTokens(db: Db, connection: string, tokens: Tokens): Promise<void> {
  await saveSecret(db, { connection_id: connection }, 'tokens', JSON.stringify({ access: tokens.access, refresh: tokens.refresh }));
  rows(await db.from('mls_connections').update({ token_expires_at: tokens.expiresAt, refresh_lock: null }).eq('id', connection));
}

export async function log(db: Db, entry: { config_id?: string | null; connection_id?: string | null; actor?: string | null; level?: 'info' | 'warning' | 'error'; event: string; message?: string }): Promise<void> {
  await db.from('mls_logs').insert({ ...entry, message: (entry.message ?? '').slice(0, 500) });
}

async function accessToken(db: Db, config: MlsConfig, connection: MlsConnection, client: Client, force: boolean): Promise<string> {
  if (config.auth_method === 'token' && config.mode === 'live') {
    const token = await readSecret(db, { config_id: config.id }, 'access_token');
    if (!token) throw new MlsError('config', 'Jeton d’accès absent');
    return token;
  }
  const stored = async () => JSON.parse(await readSecret(db, { connection_id: connection.id }, 'tokens') || '{}') as { access?: string; refresh?: string };
  const tokens = await stored();
  const expires = connection.token_expires_at ? Date.parse(connection.token_expires_at) : 0;
  if (tokens.access && !force && expires > Date.now() + 120_000) return tokens.access;
  if (!tokens.refresh) throw new MlsError('expired', 'Aucun jeton de renouvellement');

  // A refresh token may work only once: a single process renews it, the others wait.
  const now = new Date();
  const mine = rows<unknown[]>(await db.from('mls_connections').update({ refresh_lock: new Date(now.getTime() + 30_000).toISOString() })
    .eq('id', connection.id).or(`refresh_lock.is.null,refresh_lock.lt.${now.toISOString()}`).select('id'));
  if (!mine.length) {
    for (let i = 0; i < 10; i++) {
      await new Promise((done) => setTimeout(done, 500));
      const latest = await stored();
      if (latest.access && latest.access !== tokens.access) return latest.access;
    }
    throw new MlsError('unavailable', 'Renouvellement du jeton en cours');
  }
  try {
    const next = await refreshTokens(client, config, await clientSecret(db, config), tokens.refresh);
    await saveTokens(db, connection.id, next);
    connection.token_expires_at = next.expiresAt;
    return next.access;
  } catch (error) {
    await db.from('mls_connections').update({ refresh_lock: null }).eq('id', connection.id);
    throw error;
  }
}

/** Runs a provider call for one agent: valid token, one renewal if refused, errors recorded. */
export async function callMls<T>(db: Db, config: MlsConfig, connection: MlsConnection, work: (adapter: MlsAdapter, token: string) => Promise<T>, visitor = ''): Promise<T> {
  if (!usable(config, connection.tenant_id)) throw new MlsError('permission', 'Configuration désactivée, suspendue ou non attribuée');
  const client = clientFor(db, config, visitor), adapter = adapterFor(client, config);
  try {
    try {
      return await work(adapter, await accessToken(db, config, connection, client, false));
    } catch (error) {
      if (!(error instanceof MlsError) || error.kind !== 'expired' || config.auth_method === 'token') throw error;
      return await work(adapter, await accessToken(db, config, connection, client, true));
    }
  } catch (error) {
    // A visitor in a hurry is not a fault of the agent's connection.
    if (error instanceof MlsError && error.kind !== 'busy') {
      const lost = error.kind === 'expired' || error.kind === 'auth';
      await db.from('mls_connections').update({ last_error: error.message, ...(lost ? { status: 'expired' } : {}) }).eq('id', connection.id);
      if (error.kind !== 'unsupported') await log(db, { config_id: config.id, connection_id: connection.id, level: lost || error.kind === 'config' ? 'error' : 'warning', event: `api.${error.kind}`, message: error.detail });
    }
    throw error;
  }
}
