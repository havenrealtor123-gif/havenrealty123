// Sync engine. Works from a queue kept in the database, one page at a time: it can
// stop at any moment (time limit, crash, quota) and go on from the last page saved.
import { localeFrom } from '../ui/format';
import { toItem } from './convert';
import type { Db } from './flags';
import { callMls, loadConfig, log, rows } from './server';
import { MlsError, type MlsConfig, type MlsConnection, type NormalizedListing } from './types';

type State = { from?: string; to?: string; page?: number; since?: string; after?: string; errors?: number };
type Job = { id: number; connection_id: string; kind: 'own' | 'reconcile' | 'saved'; attempts: number; state: State; stats: Record<string, number>; locked_until: string };
const LEASE = 180_000;
/** The MLS caches its answers for ten minutes: every pass starts again a little earlier. */
const OVERLAP = 15 * 60_000;
const MAX_ERRORS = 6;

class Lost extends Error {}

export async function enqueue(db: Db, connection: string, kind: Job['kind']): Promise<void> {
  const { error } = await db.from('mls_sync_jobs').insert({ connection_id: connection, kind });
  if (error && error.code !== '23505') throw new Error(error.message); // 23505: already waiting
}

/** Works through the queue until it is empty or the time is up. */
export async function runQueue(db: Db, { connection = null, budgetMs = 45_000, workers = 1 }: { connection?: string | null; budgetMs?: number; workers?: number } = {}) {
  const deadline = Date.now() + budgetMs;
  const done = { jobs: 0, failed: 0 };
  const work = async () => { while (Date.now() < deadline) {
    const [job] = rows<Job[]>(await db.rpc('mls_claim_job', { only_connection: connection })) ?? [];
    if (!job) break;
    if (await runJob(db, job, deadline)) done.jobs++; else done.failed++;
  } };
  await Promise.all(Array.from({ length: workers }, work));
  return done;
}

async function runJob(db: Db, job: Job, deadline: number): Promise<boolean> {
  /** `attempts` identifies this run: if another worker has taken over, nothing is written. */
  const save = async (patch: Record<string, unknown>) => {
    const kept = rows<unknown[]>(await db.from('mls_sync_jobs').update(patch).eq('id', job.id).eq('attempts', job.attempts).eq('status', 'running').select('id'));
    if (!kept.length) throw new Lost();
  };
  const checkpoint = () => save({ state: job.state, stats: job.stats, locked_until: new Date(Date.now() + LEASE).toISOString() });
  let config: MlsConfig | undefined;
  try {
    const connection = rows<MlsConnection>(await db.from('mls_connections').select('*').eq('id', job.connection_id).single());
    config = await loadConfig(db, connection.config_id);
    const finished = await (job.kind === 'saved' ? syncSaved : syncOwn)(db, config, connection, job, checkpoint, deadline);
    if (!finished) { await save({ status: 'queued', locked_until: null, state: job.state, stats: job.stats, run_after: new Date().toISOString() }); return true; }
    await save({ status: 'done', finished_at: new Date().toISOString(), locked_until: null, state: {}, stats: job.stats, error: '' });
    return true;
  } catch (error) {
    if (error instanceof Lost) return false;
    const known = error instanceof MlsError ? error : null;
    const errors = (job.state.errors ?? 0) + 1;
    const later = known && ['quota', 'unavailable', 'invalid'].includes(known.kind) && errors < MAX_ERRORS;
    // 1, 2, 4, 8, 16 minutes, or what the MLS asks for.
    const wait = Math.max((known?.retryAfter ?? 0) * 1000, 60_000 * 2 ** (errors - 1));
    const message = known?.message ?? 'La synchronisation a échoué. L’administrateur en est informé.';
    if (!known) await log(db, { config_id: config?.id, connection_id: job.connection_id, level: 'error', event: 'sync.error', message: error instanceof Error ? error.message : '' });
    await db.from('mls_connections').update({ last_error: message }).eq('id', job.connection_id);
    await db.from('mls_sync_jobs').update(later
      ? { status: 'queued', locked_until: null, state: { ...job.state, errors }, stats: job.stats, error: message, run_after: new Date(Date.now() + wait).toISOString() }
      : { status: 'failed', locked_until: null, stats: job.stats, error: message, finished_at: new Date().toISOString() })
      .eq('id', job.id).eq('attempts', job.attempts).eq('status', 'running');
    return false;
  }
}

/** The agent's own listings: what changed ('own'), or all of them ('reconcile'). */
async function syncOwn(db: Db, config: MlsConfig, connection: MlsConnection, job: Job, checkpoint: () => Promise<void>, deadline: number): Promise<boolean> {
  const full = job.kind === 'reconcile' || !connection.cursor_at;
  const state = job.state;
  state.to ??= new Date().toISOString();
  state.from ??= full ? '1970-01-01T00:00:00Z' : new Date(Date.parse(connection.cursor_at!) - OVERLAP).toISOString();
  state.page ??= 1;
  // Start of the pass by the database clock, the one that stamps the listings.
  state.since ??= new Date(Date.parse(job.locked_until) - LEASE).toISOString();
  await checkpoint();

  const [place, settings] = await Promise.all([
    db.rpc('haven_public_locale', { target: connection.tenant_id }),
    db.from('mls_site_settings').select('auto_publish').eq('tenant_id', connection.tenant_id).maybeSingle(),
  ]);
  const locale = rows<{ currency?: string; country?: string } | null>(place);
  const { unit } = localeFrom(locale?.currency, locale?.country);
  const publish = rows<{ auto_publish: boolean } | null>(settings)?.auto_publish === true;

  for (;;) {
    if (Date.now() > deadline) return false;
    const { page: at, from, to } = state as Required<State>;
    const read = () => callMls(db, config, connection, async (adapter, token) => ({ ...(await adapter.mine(token, connection.account_id, { from, to, page: at })), size: adapter.pageSize }));
    let found = await read();
    // An empty answer would remove everything: ask twice before believing it.
    if (full && !found.total && at === 1 && !job.stats.read) found = await read();
    if (found.items.length) {
      const result = rows<Record<string, number>>(await db.rpc('mls_apply_listings', { connection: connection.id, items: found.items.map((l) => toItem(l, config, unit)), publish }));
      for (const [key, n] of Object.entries(result)) job.stats[key] = (job.stats[key] ?? 0) + n;
      job.stats.read = (job.stats.read ?? 0) + found.items.length;
    }
    if (at * found.size >= found.total) break;
    // Go on from the last date rather than by page number: a listing modified in the
    // meantime moves to the end and shifts the pages, but never the dates.
    const last = found.items.at(-1)?.modifiedAt;
    if (last && Date.parse(last) - Date.parse(from) >= 1000) { state.from = last; state.page = 1; } else state.page = at + 1;
    await checkpoint();
  }

  if (full) await refreshRules(db, config, connection);
  if (full) job.stats.removed = rows<number>(await db.rpc('mls_remove_unseen', { connection: connection.id, since: state.since }));
  const now = new Date().toISOString();
  rows(await db.from('mls_connections').update({ cursor_at: state.to, last_sync_at: now, last_error: '', ...(full ? { last_reconcile_at: now } : {}) }).eq('id', connection.id));
  return true;
}

/** The MLS may change its notices and display rules: read again once a day. */
async function refreshRules(db: Db, config: MlsConfig, connection: MlsConnection): Promise<void> {
  if (Date.now() - Date.parse(config.capabilities.readAt ?? '1970-01-01') < 24 * 3_600_000) return;
  try {
    rows(await db.from('mls_configs').update({ capabilities: await callMls(db, config, connection, (adapter, token) => adapter.capabilities(token)) }).eq('id', config.id));
  } catch (error) { if (!(error instanceof MlsError)) throw error; } // the previous rules stay
}

/** Followed listings, one by one. A withdrawn listing keeps its reference, not its data. */
async function syncSaved(db: Db, config: MlsConfig, connection: MlsConnection, job: Job, checkpoint: () => Promise<void>, deadline: number): Promise<boolean> {
  const links = rows<{ listing_id: string }[]>(await db.from('agent_mls_listings').select('listing_id').eq('tenant_id', connection.tenant_id).eq('user_id', connection.user_id).order('listing_id'));
  for (const { listing_id: id } of links) {
    if (job.state.after && id <= job.state.after) continue;
    if (Date.now() > deadline) return false;
    const row = rows<{ config_id: string; listing_key: string; fetched_at: string | null } | null>(await db.from('mls_listings').select('config_id, listing_key, fetched_at').eq('id', id).maybeSingle());
    // Shared catalogue: another agent may just have refreshed it.
    const recent = row?.fetched_at && Date.now() - Date.parse(row.fetched_at) < config.saved_minutes * 30_000;
    if (row && row.config_id === config.id && !recent) {
      const listing = await callMls(db, config, connection, (adapter, token) => adapter.get(token, row.listing_key));
      rows(await db.from('mls_listings').update(stored(config, listing)).eq('id', id));
      job.stats[listing ? 'read' : 'removed'] = (job.stats[listing ? 'read' : 'removed'] ?? 0) + 1;
    }
    job.state.after = id;
    await checkpoint();
  }
  rows(await db.from('mls_connections').update({ last_saved_at: new Date().toISOString(), last_error: '' }).eq('id', connection.id));
  return true;
}

/** Without the replication right, the licence allows a temporary copy of 24 hours at most. */
export const stored = (config: MlsConfig, listing: NormalizedListing | null) => ({
  data: listing, modified_at: listing?.modifiedAt ?? null, fetched_at: new Date().toISOString(),
  expires_at: listing ? new Date(Date.now() + (config.replication ? 72 : 24) * 3_600_000).toISOString() : null,
});
