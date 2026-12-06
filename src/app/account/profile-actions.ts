'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '../../lib/supabase/server';

export type ProfileState = { error?: string; message?: string };

const TEXT_FIELDS = ['display_name', 'phone', 'company_name', 'city', 'license'] as const;

export async function saveProfile(_prev: ProfileState, formData: FormData): Promise<ProfileState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée, reconnecte-toi.' };

  const row: Record<string, string> = { user_id: user.id, updated_at: new Date().toISOString() };
  for (const field of TEXT_FIELDS) row[field] = String(formData.get(field) ?? '').trim();

  const { error } = await supabase.from('agent_profiles').upsert(row, { onConflict: 'user_id' });
  if (error) return { error: error.message };

  revalidatePath('/account');
  return { message: 'Profil enregistré.' };
}

export async function savePreferences(_prev: ProfileState, formData: FormData): Promise<ProfileState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée.' };

  const row: Record<string, unknown> = { user_id: user.id, updated_at: new Date().toISOString() };
  row.accent = String(formData.get('accent') ?? '#3568e8').trim();
  row.theme = formData.get('theme') === 'dark' ? 'dark' : 'light';
  row.notif_leads = formData.get('notif_leads') === 'on';
  row.notif_events = formData.get('notif_events') === 'on';
  row.notif_tasks = formData.get('notif_tasks') === 'on';
  row.notif_digest = formData.get('notif_digest') === 'on';

  const { error } = await supabase.from('agent_profiles').upsert(row, { onConflict: 'user_id' });
  if (error) return { error: error.message };

  revalidatePath('/account');
  return { message: 'Préférences enregistrées.' };
}
