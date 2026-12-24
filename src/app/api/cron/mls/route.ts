import { runAlerts } from '../../../../lib/mls/alerts';
import { sameSecret } from '../../../../lib/mls/crypto';
import { rows } from '../../../../lib/mls/server';
import { runQueue } from '../../../../lib/mls/sync';
import { createAdminClient } from '../../../../lib/supabase/admin';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Called every 5 minutes by a scheduler (see docs/mls/schedule.sql). Stops by itself before the time limit. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !sameSecret(request.headers.get('authorization') ?? '', `Bearer ${secret}`)) return new Response('Unauthorized', { status: 401 });
  const db = createAdminClient();
  try {
    rows(await db.rpc('mls_purge'));
    const queued = rows<number>(await db.rpc('mls_enqueue_due'));
    const sync = await runQueue(db, { budgetMs: 30_000, workers: 8 });
    return Response.json({ queued, ...sync, alerts: await runAlerts(db, { budgetMs: 10_000 }) });
  } catch (error) {
    console.error('MLS cron', error instanceof Error ? error.message : error);
    return Response.json({ error: 'Synchronisation interrompue.' }, { status: 500 });
  }
}
