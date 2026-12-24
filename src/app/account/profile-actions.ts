'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '../../lib/supabase/server';
import { createAdminClient } from '../../lib/supabase/admin';

export type ProfileState = { error?: string; message?: string };

const TEXT_FIELDS = ['display_name', 'phone', 'company_name', 'city', 'license'] as const;
const IMAGE_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

async function uploadImage(value: FormDataEntryValue | null, tenantId: string, userId: string, kind: 'photo' | 'logo') {
  if (!(value instanceof File) || value.size === 0) return { path: '' };
  const ext = IMAGE_EXT[value.type];
  if (!ext) return { path: '', error: 'Format accepté : JPEG, PNG ou WebP.' };
  if (value.size > 2_000_000) return { path: '', error: 'Image trop volumineuse (2 Mo maximum).' };
  const path = `${tenantId}/profile/${userId}-${kind}-${crypto.randomUUID()}.${ext}`;
  const { error } = await createAdminClient().storage.from('haven-media').upload(path, value, { contentType: value.type });
  return error ? { path: '', error: error.message } : { path };
}

async function removeImage(path: string) {
  if (path) await createAdminClient().storage.from('haven-media').remove([path]);
}

export async function saveProfile(_prev: ProfileState, formData: FormData): Promise<ProfileState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée, reconnectez-vous.' };

  const row: Record<string, string> = { user_id: user.id, updated_at: new Date().toISOString() };
  for (const field of TEXT_FIELDS) row[field] = String(formData.get(field) ?? '').trim();
  if (!row.display_name || !row.company_name) return { error: 'Le nom et l’agence sont requis.' };

  const { data: memberships } = await supabase.from('tenant_members').select('tenant_id,role');
  const owner = memberships?.find((m) => m.role === 'owner');
  const tenantId = owner?.tenant_id;
  const mediaTenantId = tenantId ?? memberships?.[0]?.tenant_id;
  if (!mediaTenantId) return { error: 'Aucun espace associé à ce compte.' };
  const photo = await uploadImage(formData.get('photo'), mediaTenantId, user.id, 'photo');
  if (photo.error) return { error: photo.error };
  if (photo.path) row.photo_url = photo.path;
  const { data: oldProfile } = await supabase.from('agent_profiles').select('photo_url').eq('user_id', user.id).maybeSingle();
  const admin = tenantId ? createAdminClient() : null;
  const previous = tenantId ? await admin!.from('tenants').select('name,company,city').eq('id', tenantId).maybeSingle() : null;
  if (previous?.error || (tenantId && !previous?.data)) { await removeImage(photo.path); return { error: 'Agence introuvable.' }; }
  if (tenantId) {
    const updated = await admin!.from('tenants').update({ name: row.display_name, company: row.company_name, city: row.city }).eq('id', tenantId).select('id');
    if (updated.error || !updated.data?.length) { await removeImage(photo.path); return { error: 'Synchronisation de l’agence impossible.' }; }
  }

  const { error } = await supabase.from('agent_profiles').upsert(row, { onConflict: 'user_id' });
  if (error) {
    if (tenantId && previous?.data) await admin!.from('tenants').update(previous.data).eq('id', tenantId);
    await removeImage(photo.path);
    return { error: error.message };
  }
  if (photo.path && oldProfile?.photo_url?.startsWith(`${mediaTenantId}/profile/`)) await removeImage(oldProfile.photo_url);

  revalidatePath('/account');
  revalidatePath('/website');
  return { message: 'Profil enregistré.' };
}

export async function savePreferences(_prev: ProfileState, formData: FormData): Promise<ProfileState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée.' };

  const row: Record<string, unknown> = { user_id: user.id, updated_at: new Date().toISOString() };
  const kind = String(formData.get('preferencesKind') ?? '');
  let oldLogo = '';
  let logoTenantId = '';
  if (kind === 'brand') {
    const accent = String(formData.get('accent') ?? '').trim();
    if (!/^#[0-9a-f]{6}$/i.test(accent)) return { error: 'Couleur invalide.' };
    row.accent = accent;
    row.theme = formData.get('theme') === 'dark' ? 'dark' : 'light';
    const { data: memberships } = await supabase.from('tenant_members').select('tenant_id').limit(1);
    const tenantId = memberships?.[0]?.tenant_id;
    if (!tenantId) return { error: 'Aucun espace associé à ce compte.' };
    logoTenantId = tenantId;
    const { data: oldProfile } = await supabase.from('agent_profiles').select('logo_url').eq('user_id', user.id).maybeSingle();
    oldLogo = oldProfile?.logo_url ?? '';
    const logo = await uploadImage(formData.get('logo'), tenantId, user.id, 'logo');
    if (logo.error) return { error: logo.error };
    if (logo.path) row.logo_url = logo.path;
  } else if (kind === 'notifications') {
    for (const key of ['notif_leads', 'notif_events', 'notif_tasks', 'notif_digest']) row[key] = formData.get(key) === 'on';
  } else return { error: 'Préférence inconnue.' };

  const { error } = await supabase.from('agent_profiles').upsert(row, { onConflict: 'user_id' });
  if (error) {
    if (typeof row.logo_url === 'string') await removeImage(row.logo_url);
    return { error: error.message };
  }
  if (typeof row.logo_url === 'string' && oldLogo.startsWith(`${logoTenantId}/profile/`)) await removeImage(oldLogo);

  revalidatePath('/account');
  return { message: 'Préférences enregistrées.' };
}
