import type { EmailOtpType } from '@supabase/supabase-js';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { createClient } from '../../../lib/supabase/server';

/**
 * Email confirmation handler. Supabase sends the user a link to this route with
 * `token_hash` and `type` query params (configure the email template to use
 * `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type={{ .Type }}`).
 * We exchange the token for a session (cookies are written by the server
 * client) and then redirect the user on.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;

  // Only allow same-origin relative redirects to avoid an open redirect.
  const requestedNext = searchParams.get('next') ?? '/account';
  const next =
    requestedNext.startsWith('/') && !requestedNext.startsWith('//')
      ? requestedNext
      : '/account';

  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      redirect(next);
    }
  }

  // Missing, invalid, or expired link.
  redirect('/auth/login?error=confirmation');
}
