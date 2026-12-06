import { createClient } from '../../../../lib/supabase/server';

export const dynamic = 'force-dynamic';

/** Sign the admin out (clears the Supabase session cookies). */
export async function POST() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return Response.json({ ok: true });
}
