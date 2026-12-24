'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '../../lib/supabase/server';
import { createAdminClient } from '../../lib/supabase/admin';
import { cleanPhoto } from '../../lib/media/clean-photo';
import { isMlsId } from '../../lib/mls/convert';

export type PhotoState = { error?: string; message?: string };

const BUCKET = 'haven-media';
const MAX_BYTES = 52_428_800; // 50 Mo, matches the bucket's file_size_limit
// Image mime types the bucket accepts, mapped to a file extension.
const IMAGE_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

/** True if the signed-in user may edit the given tenant (owner/editor). */
async function canEdit(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tenantId: string,
): Promise<boolean> {
  const { data } = await supabase.rpc('haven_access', { target: tenantId, edit: true });
  return data === true;
}

export async function uploadPropertyPhoto(_prev: PhotoState, formData: FormData): Promise<PhotoState> {
  const propertyId = String(formData.get('propertyId') ?? '');
  const file = formData.get('file');

  if (!propertyId) return { error: 'Propriété manquante.' };
  if (isMlsId(propertyId)) return { error: 'Les photos de ce bien viennent du MLS.' };
  if (!(file instanceof File) || file.size === 0) return { error: 'Choisissez un fichier image.' };
  if (file.size > MAX_BYTES) return { error: 'Fichier trop volumineux (max 50 Mo).' };
  const ext = IMAGE_EXT[file.type];
  if (!ext) return { error: 'Format non supporté (JPEG, PNG, WebP ou AVIF).' };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée, reconnectez-vous.' };

  // Resolve the property's tenant under the user's RLS (confirms the property
  // is visible to them), then require edit rights before the privileged write.
  const { data: prop } = await supabase.from('properties').select('tenant_id').eq('id', propertyId).maybeSingle();
  const tenantId = (prop as { tenant_id?: string } | null)?.tenant_id;
  if (!tenantId) return { error: 'Propriété introuvable.' };
  if (!(await canEdit(supabase, tenantId))) {
    return { error: "Tu n'as pas les droits d'édition sur cet espace." };
  }

  // Storage RLS can't see the user's auth.uid(), so upload with the service
  // role (server-only). Authorization was just enforced above.
  let bytes: Uint8Array;
  try { bytes = await cleanPhoto(new Uint8Array(await file.arrayBuffer()), file.type); }
  catch { return { error: 'Cette image est illisible. Essaie un autre fichier.' }; }

  const admin = createAdminClient();
  const path = `${tenantId}/properties/${propertyId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: file.type });
  if (error) return { error: error.message };

  revalidatePath(`/properties/${propertyId}/edit`);
  return { message: 'Photo ajoutée.' };
}

export async function deletePropertyPhoto(formData: FormData): Promise<void> {
  const path = String(formData.get('path') ?? '');
  const propertyId = String(formData.get('propertyId') ?? '');
  if (!path) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  // The object path starts with the tenant id; require edit rights on it.
  const tenantId = path.split('/')[0];
  if (!tenantId || !(await canEdit(supabase, tenantId))) return;

  const admin = createAdminClient();
  await admin.storage.from(BUCKET).remove([path]);
  revalidatePath(`/properties/${propertyId}/edit`);
}
