import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

/**
 * Supabase client for use on the server (Server Components, Route Handlers,
 * Server Actions). It reads and writes the session cookies so that the user's
 * auth state is available server-side, and database queries run under that
 * user's Row Level Security policies.
 *
 * In this Next.js version `cookies()` is async, so this factory is async too:
 *   import { createClient } from '../lib/supabase/server';
 *   const supabase = await createClient();
 *
 * Note: session refresh (rewriting cookies on expiry) belongs in `proxy.ts`
 * (this version's renamed middleware), not here.
 */
export async function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      'Missing Supabase environment variables: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local',
    );
  }

  const cookieStore = await cookies();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // `setAll` was called from a Server Component, where cookies are
          // read-only. This can be ignored when a `proxy.ts` refreshes the
          // session on each request.
        }
      },
    },
  });
}
