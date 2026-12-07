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

  const { data: memberships } = await supabase.from('tenant_members').select('tenant_id').limit(1);
  if (!memberships?.length) return null;

  const { count } = await supabase
    .from('tasks')
    .select('id', { count: 'exact', head: true })
    .eq('done', false);

  const localpart = (user.email ?? 'agent').split('@')[0];
  const displayName = localpart.charAt(0).toUpperCase() + localpart.slice(1);

  return { user, displayName, company: 'Mon espace Haven', pendingTasks: count ?? 0 };
}
