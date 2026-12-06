import { createClient } from '../../../../lib/supabase/server';
import { createAdminClient } from '../../../../lib/supabase/admin';
import { ROLE_LABELS, type PlatformRole } from '../../../../lib/admin/authz';

export const dynamic = 'force-dynamic';

/**
 * Admin sign-in. Signs the user in with Supabase Auth (which sets the session
 * cookies the other /api/admin routes read), then checks they are an active
 * platform member. A non-admin is signed straight back out, so a plain Haven
 * agent can never hold an admin session.
 */
export async function POST(request: Request) {
  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Requête invalide.' }, { status: 400 });
  }
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  if (!email || !password) {
    return Response.json({ error: 'Email et mot de passe requis.' }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    return Response.json({ error: 'Identifiants incorrects.' }, { status: 401 });
  }

  const service = createAdminClient();
  const { data: member } = await service
    .from('platform_members')
    .select('role, name, status')
    .eq('user_id', data.user.id)
    .maybeSingle();

  if (!member || member.status !== 'Actif') {
    await supabase.auth.signOut();
    return Response.json(
      { error: "Ce compte n'a pas accès à l'administration de la plateforme." },
      { status: 403 },
    );
  }

  const role = member.role as PlatformRole;
  return Response.json({
    user: {
      id: data.user.id,
      name: member.name || email.split('@')[0],
      email: data.user.email,
      role: ROLE_LABELS[role] ?? role,
    },
  });
}
