import { after } from 'next/server';
import { digest } from '../../../../lib/mls/crypto';
import { getAgentMls } from '../../../../lib/mls/agent';
import { checkIdToken, exchangeCode } from '../../../../lib/mls/oidc';
import { adapterFor, clientFor, clientSecret, log, rows, saveTokens } from '../../../../lib/mls/server';
import { enqueue, runQueue } from '../../../../lib/mls/sync';
import { MlsError } from '../../../../lib/mls/types';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Return from Flexmls. The state works once, for ten minutes, for the agent who asked for it. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const back = (query: string) => new Response(null, { status: 303, headers: { Location: `/account/flexmls?${query}`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  const agent = await getAgentMls();
  if (!agent) return new Response(null, { status: 303, headers: { Location: '/auth/login' } });
  const { db } = agent;
  const state = url.searchParams.get('state') ?? '';
  const [asked] = rows<{ nonce: string; config_id: string; tenant_id: string; user_id: string; expires_at: string }[]>(
    await db.from('mls_oauth_states').delete().eq('state_hash', digest(state)).select('nonce, config_id, tenant_id, user_id, expires_at'));
  if (!asked || asked.user_id !== agent.userId || asked.tenant_id !== agent.tenant || Date.parse(asked.expires_at) < Date.now()) return back('error=state');
  const link = agent.links.find((item) => item.config.id === asked.config_id);
  if (!link || !agent.canEdit || !agent.features.mls_auth) return back('error=rights');
  if (url.searchParams.has('error')) return back('error=refused');

  const { config } = link;
  try {
    const client = clientFor(db, config);
    const tokens = await exchangeCode(client, config, await clientSecret(db, config), (url.searchParams.get('code') ?? '').slice(0, 2000));
    checkIdToken(tokens.idToken, asked.nonce, config.client_id);
    const adapter = adapterFor(client, config);
    const account = await adapter.account(tokens.access);
    // Official notices and searchable fields of this MLS, read with the first account that connects.
    if (!config.capabilities.mlsName) try {
      rows(await db.from('mls_configs').update({ capabilities: await adapter.capabilities(tokens.access) }).eq('id', config.id));
    } catch (error) { if (!(error instanceof MlsError)) throw error; await log(db, { config_id: config.id, level: 'warning', event: `capabilities.${error.kind}`, message: error.detail }); }
    const connection = rows<{ id: string }>(await db.from('mls_connections').upsert({
      config_id: config.id, tenant_id: agent.tenant, user_id: agent.userId, status: 'active', account_id: account.id, account_name: account.name,
      mls_id: account.mlsId, mls_name: account.mlsName, last_error: '', cursor_at: null, last_reconcile_at: null, // perhaps another account: read everything again
    }, { onConflict: 'config_id,tenant_id,user_id' }).select('id').single());
    await saveTokens(db, connection.id, tokens);
    await log(db, { config_id: config.id, connection_id: connection.id, actor: agent.userId, event: 'agent.connect' });
    if (agent.features.mls_sync) {
      await enqueue(db, connection.id, 'reconcile');
      after(() => runQueue(db, { connection: connection.id, budgetMs: 40_000 }).then(() => undefined));
    }
    return back('ok=connected');
  } catch (error) {
    if (!(error instanceof MlsError)) throw error;
    await log(db, { config_id: config.id, actor: agent.userId, level: 'error', event: `connect.${error.kind}`, message: error.detail });
    return back(`error=${error.kind === 'config' ? 'config' : error.kind === 'unavailable' || error.kind === 'quota' ? 'unavailable' : 'refused'}`);
  }
}
