import type { NextRequest } from 'next/server';
import { updateSession } from './lib/supabase/update-session';

/**
 * Proxy (this Next.js version's renamed middleware). Runs on the server before
 * routes are rendered. Here it only refreshes the Supabase auth session so that
 * cookies stay fresh for Server Components, Route Handlers and Server Actions.
 */
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Run on every path EXCEPT:
     * - _next/static (build output), _next/image (image optimizer)
     * - favicon.ico
     * - any file with a static asset extension (the demo serves CSS/JS/images
     *   from `public/`, which must not go through session logic)
     * The leading negative lookahead keeps auth/redirects from blocking assets.
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|mjs|woff2?|ttf|map)$).*)',
  ],
};
