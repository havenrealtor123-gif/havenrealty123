import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Refreshes the Supabase auth session on every request and keeps the session
 * cookies in sync between the incoming request and the outgoing response.
 * Call this from `proxy.ts` (this Next.js version's renamed middleware).
 *
 * Return the `NextResponse` it produces as-is. Do not build a separate
 * response and copy only some fields onto it: the returned response carries the
 * refreshed auth cookies, and dropping them causes random logouts.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  // No credentials (e.g. pure demo mode): nothing to refresh, let it through
  // rather than throwing on every request and taking the whole site down.
  if (!url || !key) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
      },
    },
  });

  // Touch the user so Supabase can rotate an expired token and write the
  // refreshed cookies onto `supabaseResponse`. Keep this call: removing it
  // leads to hard-to-debug random logouts. Do not run privileged logic here —
  // authorization belongs in each Route Handler / Server Function.
  await supabase.auth.getUser();

  return supabaseResponse;
}
