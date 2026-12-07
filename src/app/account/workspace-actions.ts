'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { createAdminClient } from '../../lib/supabase/admin';

export async function selectWorkspace(formData: FormData): Promise<void> {
  const tenantId = String(formData.get('tenantId') ?? '');
  if (!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(tenantId)) return;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/auth/login');
  const { data: membership } = await createAdminClient()
    .from('tenant_members')
    .select('tenant_id,tenants!inner(active)')
    .eq('user_id', user.id)
    .eq('tenant_id', tenantId)
    .eq('tenants.active', true)
    .maybeSingle();
  if (!membership) return;
  const { error } = await supabase.auth.updateUser({ data: { ...user.user_metadata, active_tenant: tenantId } });
  if (error) throw new Error('Impossible de changer d’espace de travail.');
  await supabase.auth.refreshSession();
  revalidatePath('/', 'layout');
  redirect('/account');
}
