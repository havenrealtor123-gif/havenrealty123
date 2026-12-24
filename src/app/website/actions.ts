'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { createAdminClient } from '../../lib/supabase/admin';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  isFont,
  isHexColor,
  isLayout,
  mergeWebsite,
  normalizedDomain,
  sanitizeSections,
  slugIssue,
  uid,
  validDomain,
  type Layout,
  type WebsiteConfig,
} from './constants';

type Result = { ok: boolean; error?: string };

/** Resolve the tenant the current user edits (owner first), with its config. */
async function load(): Promise<{
  supabase: SupabaseClient;
  tenantId: string;
  name: string;
  role: string;
  config: WebsiteConfig;
} | null> {
  const supabase = await createClient();
  const { data: memberships } = await supabase.from('tenant_members').select('tenant_id, role');
  type M = { tenant_id: string; role: string };
  const rows = (memberships ?? []) as M[];
  const chosen = rows.find((m) => m.role === 'owner') ?? rows.find((m) => m.role === 'editor') ?? rows[0];
  if (!chosen) return null;

  const { data } = await supabase.from('tenants').select('name, website').eq('id', chosen.tenant_id).maybeSingle();
  const row = (data ?? null) as { name: string; website: unknown } | null;
  return {
    supabase,
    tenantId: chosen.tenant_id,
    name: row?.name ?? '',
    role: chosen.role,
    config: mergeWebsite(row?.website),
  };
}

const canEdit = (role: string) => role === 'owner' || role === 'editor';

/** Persist a patched website config and refresh the affected pages. */
async function save(
  ctx: { supabase: SupabaseClient; tenantId: string; role: string },
  patch: Partial<WebsiteConfig>,
  current: WebsiteConfig,
): Promise<Result> {
  if (!canEdit(ctx.role)) return { ok: false, error: 'Accès en lecture seule.' };
  const next = { ...current, ...patch };
  const { data, error } = await ctx.supabase.from('tenants').update({ website: next }).eq('id', ctx.tenantId).select('id');
  if (error) return { ok: false, error: 'Enregistrement impossible. Vérifiez vos droits (éditeur ou propriétaire).' };
  if (!data?.length) return { ok: false, error: 'Enregistrement impossible pour cet espace.' };
  revalidatePath('/website');
  revalidatePath(`/vitrine/${ctx.tenantId}`);
  return { ok: true };
}

const flag = (fd: FormData, k: string) => fd.get(k) === 'on' || fd.get(k) === 'true';
const text = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();

/**
 * Resolve the storefront renderer from a chosen admin template. The agent picks
 * a template by id; the public design is its renderer (prestige/luxury/…). We
 * read the renderer from its latest published version so an unpublished or
 * unknown id can never leak onto the public site, and fall back to the current
 * choice when the id is empty or invalid.
 */
async function resolveTemplate(
  supabase: SupabaseClient,
  templateId: unknown,
  current: WebsiteConfig,
): Promise<{ layout: Layout; templateId: string }> {
  const id = String(templateId ?? '').trim();
  if (!id) return { layout: current.layout, templateId: current.templateId };
  const { data } = await supabase
    .from('template_versions')
    .select('renderer, version')
    .eq('template_id', id)
    .eq('status', 'published')
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle();
  const renderer = (data as { renderer?: string } | null)?.renderer;
  if (isLayout(renderer)) return { layout: renderer, templateId: id };
  return { layout: current.layout, templateId: current.templateId };
}

/** Save the "Identité du site" form (identity + form options). */
export async function saveWebsiteIdentity(formData: FormData): Promise<void> {
  const ctx = await load();
  if (!ctx) redirect('/auth/login');
  const model = await resolveTemplate(ctx.supabase, formData.get('template'), ctx.config);
  const result = await save(
    ctx,
    {
      layout: model.layout,
      templateId: model.templateId,
      title: text(formData, 'title').slice(0, 90),
      tagline: text(formData, 'tagline').slice(0, 180),
      bio: text(formData, 'bio').slice(0, 2000),
      accent: text(formData, 'accent') || ctx.config.accent,
      seoTitle: text(formData, 'seoTitle').slice(0, 80),
      seoDescription: text(formData, 'seoDescription').slice(0, 200),
      contact: flag(formData, 'contact'),
      visits: flag(formData, 'visits'),
      sellers: flag(formData, 'sellers'),
      autoTask: flag(formData, 'autoTask'),
      showPhone: flag(formData, 'showPhone'),
      showEmail: flag(formData, 'showEmail'),
      publicPhone: text(formData, 'publicPhone').slice(0, 40),
      publicEmail: text(formData, 'publicEmail').slice(0, 160),
    },
    ctx.config,
  );
  redirect(result.ok ? '/website?ok=identity' : '/website?err=save');
}

/** Save the theme (colours + font) from the "Personnalisation" tab. */
export async function saveTheme(formData: FormData): Promise<void> {
  const ctx = await load();
  if (!ctx) redirect('/auth/login');
  const background = text(formData, 'background');
  const foreground = text(formData, 'foreground');
  const font = text(formData, 'font');
  const primary = text(formData, 'primary');
  const secondary = text(formData, 'secondary');
  const accent = text(formData, 'accent');
  const result = await save(
    ctx,
    {
      background: isHexColor(background) ? background : '',
      foreground: isHexColor(foreground) ? foreground : '',
      primary: isHexColor(primary) ? primary : '',
      secondary: isHexColor(secondary) ? secondary : '',
      accent: isHexColor(accent) ? accent : ctx.config.accent,
      font: isFont(font) ? font : '',
    },
    ctx.config,
  );
  if (result.ok) {
    const admin = createAdminClient();
    const { data: site } = await admin.from('sites').select('draft,published').eq('tenant_id', ctx.tenantId).maybeSingle();
    if (site) {
      const colors = { primary: isHexColor(primary) ? primary : '', secondary: isHexColor(secondary) ? secondary : '', accent: isHexColor(accent) ? accent : ctx.config.accent, background: '', foreground: '', font: isFont(font) ? font : '' };
      await admin.from('sites').update({
        draft: site.draft ? { ...site.draft, ...colors } : site.draft,
        published: site.published ? { ...site.published, ...colors } : site.published,
      }).eq('tenant_id', ctx.tenantId);
    }
  }
  redirect(result.ok ? '/website?tab=perso&ok=theme' : '/website?tab=perso&err=save');
}

/** Save the ordered list of visible home sections (posted as JSON). */
export async function saveSections(formData: FormData): Promise<void> {
  const ctx = await load();
  if (!ctx) redirect('/auth/login');
  let parsed: unknown = [];
  try {
    parsed = JSON.parse(String(formData.get('sections') ?? '[]'));
  } catch {
    parsed = [];
  }
  const result = await save(ctx, { sections: sanitizeSections(parsed) }, ctx.config);
  redirect(result.ok ? '/website?tab=perso&ok=sections' : '/website?tab=perso&err=save');
}

// Storefront media the agent can upload. Stored in the private haven-media
// bucket under "<tenant>/site/<kind>.<ext>"; the vitrine signs them for the
// public. Uploads use the service-role client (Storage RLS can't see auth.uid),
// so the caller's edit rights are enforced here, in the app.
const SITE_MEDIA: Record<
  string,
  { field: 'logo' | 'agentPhoto' | 'heroImage' | 'heroVideo'; kinds: string[]; max: number; label: string }
> = {
  logo: { field: 'logo', kinds: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'], max: 2 * 1024 * 1024, label: 'logo' },
  'agent-photo': { field: 'agentPhoto', kinds: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'], max: 8 * 1024 * 1024, label: 'photo de l’agent' },
  'hero-image': { field: 'heroImage', kinds: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'], max: 8 * 1024 * 1024, label: 'image' },
  'hero-video': { field: 'heroVideo', kinds: ['video/mp4', 'video/webm'], max: 40 * 1024 * 1024, label: 'vidéo' },
};
const BUCKET = 'haven-media';
const extFor = (mime: string) => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'video/mp4': 'mp4', 'video/webm': 'webm' })[mime] ?? 'bin';

function imageDimensions(bytes: Uint8Array, mime: string): { width: number; height: number } | null {
  if (mime === 'image/png' && bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { width: (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19], height: (bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23] };
  }
  if (mime === 'image/webp' && bytes.length >= 30 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50 && bytes[12] === 0x56 && bytes[13] === 0x50 && bytes[14] === 0x38 && bytes[15] === 0x58) {
    return { width: 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16), height: 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16) };
  }
  if (mime === 'image/jpeg' && bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) { offset += 1; continue; }
      const marker = bytes[offset + 1];
      offset += 2;
      if (marker === 0xd8 || marker === 0xd9) continue;
      if (offset + 2 > bytes.length) break;
      const length = (bytes[offset] << 8) | bytes[offset + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker) && offset + 7 < bytes.length) {
        return { height: (bytes[offset + 3] << 8) | bytes[offset + 4], width: (bytes[offset + 5] << 8) | bytes[offset + 6] };
      }
      if (length < 2) break;
      offset += length;
    }
  }
  return null;
}

/** Upload a storefront logo or hero media (image/video). */
export async function uploadSiteMedia(formData: FormData): Promise<void> {
  const ctx = await load();
  if (!ctx) redirect('/auth/login');
  if (!canEdit(ctx.role)) redirect('/website?tab=perso&err=droits');

  const spec = SITE_MEDIA[String(formData.get('kind') ?? '')];
  if (!spec) redirect('/website?tab=perso&err=type');

  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) redirect('/website?tab=perso&err=fichier');
  const f = file as File;
  if (f.size > spec.max) redirect('/website?tab=perso&err=taille');
  if (!spec.kinds.includes(f.type)) redirect('/website?tab=perso&err=format');

  const path = `${ctx.tenantId}/site/${spec.field}-${crypto.randomUUID()}.${extFor(f.type)}`;
  const bytes = new Uint8Array(await f.arrayBuffer());
  if (spec.field === 'heroImage' || spec.field === 'logo' || spec.field === 'agentPhoto') {
    const dimensions = imageDimensions(bytes, f.type);
    const minimum = spec.field === 'heroImage' ? { width: 1200, height: 600 } : spec.field === 'agentPhoto' ? { width: 600, height: 700 } : { width: 160, height: 60 };
    if (dimensions && (dimensions.width < minimum.width || dimensions.height < minimum.height)) redirect('/website?tab=perso&err=resolution');
  }
  const admin = createAdminClient();
  const { error } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: f.type, upsert: true });
  if (error) redirect('/website?tab=perso&err=upload');

  const result = await save(ctx, { [spec.field]: path }, ctx.config);
  if (!result.ok) {
    await admin.storage.from(BUCKET).remove([path]);
    redirect('/website?tab=perso&err=save');
  }
  // Remove a previous object stored under a different extension for this field.
  const prev = ctx.config[spec.field];
  if (prev && prev !== path) await admin.storage.from(BUCKET).remove([prev]);
  redirect('/website?tab=perso&ok=media');
}

/** Remove a previously uploaded storefront media. */
export async function removeSiteMedia(formData: FormData): Promise<void> {
  const ctx = await load();
  if (!ctx) redirect('/auth/login');
  if (!canEdit(ctx.role)) redirect('/website?tab=perso&err=droits');
  const spec = SITE_MEDIA[String(formData.get('kind') ?? '')];
  if (!spec) redirect('/website?tab=perso&err=type');
  const prev = ctx.config[spec.field];
  const result = await save(ctx, { [spec.field]: '' }, ctx.config);
  if (!result.ok) redirect('/website?tab=perso&err=save');
  if (prev) await createAdminClient().storage.from(BUCKET).remove([prev]);
  redirect('/website?tab=perso&ok=media');
}

/** Enable / disable the public storefront. */
export async function setSiteEnabled(enabled: boolean): Promise<Result> {
  const ctx = await load();
  if (!ctx) return { ok: false, error: 'auth' };
  return save(ctx, { enabled }, ctx.config);
}

/** Publish / unpublish one listing from the public catalogue. */
export async function togglePublishWebsite(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const publish = String(formData.get('publish') ?? '') === 'true';
  if (!id) return;
  const supabase = await createClient();
  if (publish) {
    const { data } = await supabase.from('properties').select('status').eq('id', id).maybeSingle();
    const status = (data as { status?: string } | null)?.status;
    if (status !== 'Actif' && status !== 'Sous contrat') redirect('/website?error=publish');
  }
  const { error } = await supabase.from('properties').update({ published: publish }).eq('id', id);
  if (error?.message.includes('MLS_')) redirect('/website?error=mls');
  revalidatePath('/website');
}

// --- Domaines (simulation locale) -------------------------------------------

export async function saveSlug(raw: string): Promise<Result> {
  const ctx = await load();
  if (!ctx) return { ok: false, error: 'auth' };
  const slug = String(raw || '').trim().toLowerCase();
  const issue = slugIssue(slug, ctx.config.slug);
  if (issue) return { ok: false, error: issue };
  if (!canEdit(ctx.role)) return { ok: false, error: 'Accès en lecture seule.' };
  const admin = createAdminClient();
  const oldSite = await admin.from('sites').select('slug').eq('tenant_id', ctx.tenantId).maybeSingle();
  if (oldSite.error || !oldSite.data) return { ok: false, error: 'Site introuvable.' };
  const updated = await admin.from('sites').update({ slug }).eq('tenant_id', ctx.tenantId);
  if (updated.error) return { ok: false, error: 'Sous-domaine indisponible ou invalide.' };
  const result = await save(ctx, { slug }, ctx.config);
  if (!result.ok) await admin.from('sites').update({ slug: oldSite.data.slug }).eq('tenant_id', ctx.tenantId);
  return result;
}

export async function checkSlugAvailability(raw: string): Promise<Result> {
  const ctx = await load();
  if (!ctx) return { ok: false, error: 'auth' };
  const slug = String(raw || '').trim().toLowerCase();
  const issue = slugIssue(slug, ctx.config.slug);
  if (issue) return { ok: false, error: issue };
  const { data, error } = await createAdminClient().from('sites').select('tenant_id').eq('slug', slug).maybeSingle();
  if (error) return { ok: false, error: 'Vérification indisponible. Réessayez.' };
  if (data && data.tenant_id !== ctx.tenantId) return { ok: false, error: 'Ce sous-domaine est déjà utilisé.' };
  return { ok: true };
}

export async function addDomain(raw: string): Promise<Result> {
  const ctx = await load();
  if (!ctx) return { ok: false, error: 'auth' };
  const name = normalizedDomain(raw);
  if (!validDomain(name)) return { ok: false, error: 'Saisissez un nom de domaine valide (par exemple alexmorgan.com).' };
  if (ctx.config.domains.some((d) => d.name.toLowerCase() === name)) {
    return { ok: false, error: 'Ce domaine est déjà enregistré.' };
  }
  const domains = [
    ...ctx.config.domains,
    { id: uid(), name, status: 'pending' as const, createdAt: new Date().toISOString(), verifiedAt: null },
  ];
  return save(ctx, { domains }, ctx.config);
}

export async function verifyDomain(id: string): Promise<Result> {
  const ctx = await load();
  if (!ctx) return { ok: false, error: 'auth' };
  const domains = ctx.config.domains.map((d) =>
    d.id === id ? { ...d, status: 'verified' as const, verifiedAt: new Date().toISOString() } : d,
  );
  return save(ctx, { domains }, ctx.config);
}

export async function setPrimaryDomain(id: string): Promise<Result> {
  const ctx = await load();
  if (!ctx) return { ok: false, error: 'auth' };
  if (id !== 'haven') {
    const d = ctx.config.domains.find((x) => x.id === id);
    if (!d || d.status !== 'verified') {
      return { ok: false, error: 'Le domaine doit être connecté en simulation.' };
    }
  }
  return save(ctx, { primaryDomainId: id }, ctx.config);
}

export async function disconnectDomain(id: string): Promise<Result> {
  const ctx = await load();
  if (!ctx) return { ok: false, error: 'auth' };
  const domains = ctx.config.domains.map((d) =>
    d.id === id ? { ...d, status: 'disconnected' as const, verifiedAt: null } : d,
  );
  const primaryDomainId = ctx.config.primaryDomainId === id ? 'haven' : ctx.config.primaryDomainId;
  return save(ctx, { domains, primaryDomainId }, ctx.config);
}

export async function reconnectDomain(id: string): Promise<Result> {
  const ctx = await load();
  if (!ctx) return { ok: false, error: 'auth' };
  const domains = ctx.config.domains.map((d) => (d.id === id ? { ...d, status: 'pending' as const } : d));
  return save(ctx, { domains }, ctx.config);
}

export async function removeDomain(id: string): Promise<Result> {
  const ctx = await load();
  if (!ctx) return { ok: false, error: 'auth' };
  const domains = ctx.config.domains.filter((d) => d.id !== id);
  const primaryDomainId = ctx.config.primaryDomainId === id ? 'haven' : ctx.config.primaryDomainId;
  return save(ctx, { domains, primaryDomainId }, ctx.config);
}
