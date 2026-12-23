'use server';

import { revalidatePath } from 'next/cache';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '../../lib/supabase/server';
import { createAdminClient } from '../../lib/supabase/admin';
import { cleanPhoto } from '../../lib/media/clean-photo';
import { sanitizeTheme } from '../../core/micropage-theme';
import { sanitizeMicropage, SOCIALS, type MicropageContent } from '../../core/micropage';

const BUCKET = 'haven-media';
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' };
type Fail = { ok: false; error: string };
type Saved = { ok: true; content: MicropageContent } | Fail;
const fail = (error: string): Fail => ({ ok: false, error });

/** The caller, only if they may edit this workspace. The SQL functions check it again. */
async function editor(tenant: string): Promise<SupabaseClient | null> {
  if (!/^[0-9a-f-]{36}$/i.test(String(tenant))) return null;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data } = await supabase.rpc('haven_access', { target: tenant, edit: true });
  return data === true ? supabase : null;
}

function refresh(tenant: string) {
  revalidatePath('/website');
  revalidatePath(`/vitrine/${tenant}`);
}

/** Save the draft. Nothing changes online. */
export async function saveMicropage(tenant: string, raw: MicropageContent): Promise<Saved> {
  const supabase = await editor(tenant);
  if (!supabase) return fail('Accès en lecture seule ou session expirée.');
  const content = sanitizeMicropage(raw, tenant);
  // Say which value was refused instead of dropping it silently.
  for (const { key, label } of SOCIALS) if (String(raw?.socials?.[key] ?? '').trim() && !content.socials[key]) return fail(`Le lien ${label} n’est pas valide.`);
  if (String(raw?.email ?? '').trim() && !content.email) return fail('L’adresse e-mail n’est pas valide.');

  // The website media manager deletes the files it replaces: keep our own copy.
  const storage = createAdminClient().storage.from(BUCKET);
  for (const field of ['photo', 'cover'] as const) {
    const path = content[field];
    if (!path.startsWith(`${tenant}/site/`)) continue;
    const copy = `${tenant}/micropage/${field}-${crypto.randomUUID()}.${path.split('.').pop()}`;
    const { error } = await storage.copy(path, copy);
    if (!error) content[field] = copy;
  }
  const { error } = await supabase.rpc('haven_save_micropage', { target: tenant, content });
  if (error) return fail('Enregistrement impossible. Réessayez.');
  revalidatePath('/website');
  return { ok: true, content };
}

/** "Palette du site": saved at once in the draft and in the version already published. */
export async function saveMicropageTheme(tenant: string, raw: MicropageContent): Promise<Saved> {
  const supabase = await editor(tenant);
  if (!supabase) return fail('Accès en lecture seule ou session expirée.');
  const theme = sanitizeTheme(raw?.theme);
  if (raw?.theme?.palette && !theme.palette) return fail('Choisissez trois couleurs valides, par exemple #12406b.');
  const { data } = await supabase.from('micropages').select('draft').eq('tenant_id', tenant).maybeSingle();
  // Never saved before: the first draft is written whole.
  if (!data?.draft || !Object.keys(data.draft).length) return saveMicropage(tenant, raw);
  const { error } = await supabase.rpc('haven_save_micropage_theme', { target: tenant, theme });
  if (error) return fail('Enregistrement impossible. Réessayez.');
  refresh(tenant);
  return { ok: true, content: sanitizeMicropage({ ...data.draft, theme }, tenant) };
}

/** Save, publish and put the micropage online. The full website is kept. */
export async function publishMicropage(tenant: string, raw: MicropageContent): Promise<Saved> {
  const saved = await saveMicropage(tenant, raw);
  if (!saved.ok) return saved;
  if (!saved.content.name) return fail('Indiquez votre nom avant de publier.');
  if (!saved.content.templateId) return fail('Choisissez un modèle avant de publier.');
  const supabase = await createClient();
  const { error } = await supabase.rpc('haven_publish_micropage', { target: tenant, model: saved.content.templateId });
  if (error) return fail(error.message.includes('Model unavailable') ? 'Ce modèle n’est pas disponible. Choisissez-en un autre.' : 'Publication impossible. Votre brouillon est enregistré.');
  refresh(tenant);
  return saved;
}

/** Switch the type shown on the public address, without touching either content. */
export async function putSiteOnline(tenant: string, kind: 'website' | 'micropage'): Promise<{ ok: true } | Fail> {
  const supabase = await editor(tenant);
  if (!supabase) return fail('Accès en lecture seule ou session expirée.');
  const { error } = await supabase.rpc('haven_set_site_type', { target: tenant, kind });
  if (error) return fail(error.message.includes('never published') ? 'Publiez d’abord votre micropage.' : 'Changement impossible. Réessayez.');
  refresh(tenant);
  return { ok: true };
}

/** Upload an image for the draft. Older files stay: the online version may use them. */
export async function uploadMicropageMedia(formData: FormData): Promise<{ ok: true; path: string; url: string } | Fail> {
  const tenant = String(formData.get('tenant') ?? '');
  if (!(await editor(tenant))) return fail('Accès en lecture seule ou session expirée.');
  const file = formData.get('file');
  if (!(file instanceof File) || !file.size) return fail('Sélectionnez une image.');
  if (!EXT[file.type]) return fail('Utilisez une image JPG, PNG, WebP ou AVIF.');
  if (file.size > 8 * 1024 * 1024) return fail('L’image dépasse 8 Mo.');
  let bytes: Uint8Array;
  try { bytes = await cleanPhoto(new Uint8Array(await file.arrayBuffer()), file.type); }
  catch { return fail('Cette image est illisible. Essayez un autre fichier.'); }
  const storage = createAdminClient().storage.from(BUCKET);
  const path = `${tenant}/micropage/${crypto.randomUUID()}.${EXT[file.type]}`;
  const { error } = await storage.upload(path, bytes, { contentType: file.type });
  if (error) return fail('Téléversement impossible. Réessayez.');
  const { data } = await storage.createSignedUrl(path, 3600);
  return { ok: true, path, url: data?.signedUrl ?? '' };
}
