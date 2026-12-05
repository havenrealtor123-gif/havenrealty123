import { createClient as createSupabaseClient } from '@supabase/supabase-js';

/**
 * Service-role Supabase client for privileged, SERVER-ONLY operations.
 *
 * It uses the secret key, which bypasses Row Level Security, so it must never
 * be imported into a Client Component or sent to the browser. The secret key
 * lives in SUPABASE_SECRET_KEY (no NEXT_PUBLIC_ prefix), so it is never bundled
 * for the client — keep calls to this factory inside Server Actions / Server
 * Components, and always enforce authorization yourself before using it.
 *
 * Why this exists: the Storage service does not resolve the user's auth.uid()
 * when evaluating the bucket's RLS policies (the policies are correct — see the
 * haven-media policies in the schema — but storage-api doesn't set the JWT
 * claims for the DB session), so a user-scoped client cannot read or write
 * objects. We therefore perform Storage operations server-side with this client
 * and gate them in application code (authenticated user + haven_access edit).
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;

  if (!url || !secret) {
    throw new Error(
      'Missing Supabase service credentials: set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY',
    );
  }

  return createSupabaseClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
