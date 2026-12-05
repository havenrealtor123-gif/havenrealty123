import { createClient } from './supabase/server';

export type AssigneeOption = { user_id: string; email: string };

/**
 * The members of the current user's tenant, as assignment options (user_id +
 * email). Uses the haven_members RPC, which is readable by any member of the
 * tenant (not only owners), so editors can assign too. Returns [] when the user
 * has no tenant.
 */
export async function getAssignees(): Promise<AssigneeOption[]> {
  const supabase = await createClient();
  const { data: membership } = await supabase
    .from('tenant_members')
    .select('tenant_id')
    .limit(1)
    .maybeSingle();
  const tenantId = (membership as { tenant_id?: string } | null)?.tenant_id;
  if (!tenantId) return [];

  const { data } = await supabase.rpc('haven_members', { target: tenantId });
  return ((data ?? []) as { user_id: string; email: string }[]).map((m) => ({
    user_id: m.user_id,
    email: m.email,
  }));
}
