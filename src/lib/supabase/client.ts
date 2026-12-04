import { createBrowserClient } from '@supabase/ssr';

/**
 * Supabase client for use in the browser (Client Components, `'use client'`).
 *
 * Uses the public URL and publishable key, which are safe to expose to the
 * browser. Row Level Security on the database is what protects the data.
 *
 * Usage:
 *   'use client';
 *   import { createClient } from '../lib/supabase/client';
 *   const supabase = createClient();
 */
export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      'Missing Supabase environment variables: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local',
    );
  }

  return createBrowserClient(url, key);
}
