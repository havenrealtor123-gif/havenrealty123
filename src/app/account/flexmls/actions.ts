'use server';

import { after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { currencyMatches, disconnect, getAgentMls } from '../../../lib/mls/agent';
import { digest, randomToken } from '../../../lib/mls/crypto';
import { authorizeUrl } from '../../../lib/mls/oidc';
import { adapterFor, clientFor, log, readSecret, rows } from '../../../lib/mls/server';
import { enqueue, runQueue } from '../../../lib/mls/sync';
import { MlsError } from '../../../lib/mls/types';

const HOME = '/account/flexmls';

/** The agent and one of the configurations open to them; anything else goes back. */
async function chosen(formData: FormData) {
  const agent = await getAgentMls();
  if (!agent) redirect('/auth/login');
  const link = agent.links.find((item) => item.config.id === String(formData.get('config') ?? ''));
  if (!link || !agent.canEdit) redirect(`${HOME}?error=rights`);
  return { agent, link };
}

export async function connectMls(formData: FormData): Promise<void> {
  const { agent, link: { config } } = await chosen(formData);
  if (!agent.features.mls_auth) redirect(`${HOME}?error=rights`);
  if (!currencyMatches(config, agent.locale)) redirect(`${HOME}?error=currency`);
  if (config.auth_method === 'token' && config.mode === 'live') {
    let failure = '';
    try {
      const account = await adapterFor(clientFor(agent.db, config), config).account(await readSecret(agent.db, { config_id: config.id }, 'access_token'));
      const { id } = rows<{ id: string }>(await agent.db.from('mls_connections').upsert({
        config_id: config.id, tenant_id: agent.tenant, user_id: agent.userId, status: 'active', account_id: account.id, account_name: account.name,
        mls_id: account.mlsId, mls_name: account.mlsName, last_error: '', cursor_at: null, last_reconcile_at: null,
      }, { onConflict: 'config_id,tenant_id,user_id' }).select('id').single());
      if (agent.features.mls_sync) { await enqueue(agent.db, id, 'reconcile'); after(() => runQueue(agent.db, { connection: id, budgetMs: 40_000 }).then(() => undefined)); }
    } catch (error) {
      if (!(error instanceof MlsError)) throw error;
      await log(agent.db, { config_id: config.id, actor: agent.userId, level: 'error', event: `connect.${error.kind}`, message: error.detail });
      failure = error.kind === 'unavailable' || error.kind === 'quota' ? 'unavailable' : 'config';
    }
    redirect(`${HOME}?${failure ? `error=${failure}` : 'ok=connected'}`);
  }
  if (!config.site_origin || (config.mode === 'live' && !config.client_id)) redirect(`${HOME}?error=config`);
  const state = randomToken(), nonce = randomToken();
  rows(await agent.db.from('mls_oauth_states').insert({ state_hash: digest(state), nonce, config_id: config.id, tenant_id: agent.tenant, user_id: agent.userId }));
  redirect(authorizeUrl(config, state, nonce));
}

export async function syncNow(formData: FormData): Promise<void> {
  const { agent, link: { connection } } = await chosen(formData);
  if (!connection || connection.status !== 'active' || !agent.features.mls_sync) redirect(`${HOME}?error=rights`);
  const [last] = rows<{ created_at: string }[]>(await agent.db.from('mls_sync_jobs').select('created_at').eq('connection_id', connection.id).order('id', { ascending: false }).limit(1));
  if (last && Date.now() - Date.parse(last.created_at) < 60_000) redirect(`${HOME}?error=wait`);
  await enqueue(agent.db, connection.id, 'reconcile');
  await enqueue(agent.db, connection.id, 'saved');
  // Runs after the answer; whatever is left is picked up by the scheduler.
  after(() => runQueue(agent.db, { connection: connection.id, budgetMs: 40_000 }).then(() => undefined));
  redirect(`${HOME}?ok=sync`);
}

export async function setAutoSync(formData: FormData): Promise<void> {
  const { agent, link: { connection } } = await chosen(formData);
  if (connection) rows(await agent.db.from('mls_connections').update({ auto_sync: formData.get('auto') === 'true' }).eq('id', connection.id));
  revalidatePath(HOME);
}

export async function disconnectMls(formData: FormData): Promise<void> {
  const { agent, link: { config, connection } } = await chosen(formData);
  if (connection) await disconnect(agent.db, config, connection, agent.userId);
  redirect(`${HOME}?ok=disconnected`);
}
