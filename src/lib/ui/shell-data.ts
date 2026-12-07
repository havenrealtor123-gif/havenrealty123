import { createClient } from '../supabase/server';

/**
 * Data the app shell (sidebar + topbar) needs on every page: who the user is and
 * how many open tasks to badge. Returns null when there is no session, so callers
 * can fall back (e.g. the public prototype on the landing page) or redirect.
 */
export async function getShellData() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: memberships } = await supabase.from('tenant_members').select('tenant_id,role,tenants(name,company)');
  if (!memberships?.length) return null;
  const chosen = memberships.find((m) => m.role === 'owner') ?? memberships[0];
  const tenant = chosen.tenants as unknown as { name?: string; company?: string } | null;
  const { data: profile } = await supabase.from('agent_profiles').select('display_name').eq('user_id', user.id).maybeSingle();

  const { count } = await supabase
    .from('tasks')
    .select('id', { count: 'exact', head: true })
    .eq('done', false);

  const localpart = (user.email ?? 'agent').split('@')[0];
  const displayName = chosen.role === 'owner' ? tenant?.name || profile?.display_name || localpart : profile?.display_name || localpart.charAt(0).toUpperCase() + localpart.slice(1);

  return { user, displayName, company: tenant?.company || 'Mon espace Haven', pendingTasks: count ?? 0 };
}
