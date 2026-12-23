/**
 * Publish the three micropage models — idempotent.
 *
 * Run once the code AND the migration 20261223000100_micropage.sql are live:
 *   node --env-file=.env.local scripts/publish-micropage-models.mjs
 * Hide them again (nothing is deleted, pages already online stay online):
 *   node --env-file=.env.local scripts/publish-micropage-models.mjs --draft
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in the environment.');
  process.exit(1);
}
const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const status = process.argv.includes('--draft') ? 'draft' : 'published';

const { data, error } = await db.from('template_versions').update({ status })
  .in('template_id', ['micropage-essentiel', 'micropage-immersion', 'micropage-carnet']).eq('version', 1).select('template_id, status');
if (error) { console.error(error.message); process.exit(1); }
if (data.length !== 3) { console.error(`Expected 3 models, found ${data.length}. Is the migration applied?`); process.exit(1); }
for (const row of data) console.log(`${row.template_id}: ${row.status}`);
