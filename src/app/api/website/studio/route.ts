import { createClient } from '../../../../lib/supabase/server';
import { createAdminClient } from '../../../../lib/supabase/admin';
import { mergeWebsite, isLayout, sanitizeSections } from '../../../website/constants';
import { plans } from '../../../../core/catalog';
import { mediaURL } from '../../../../core/demo';

export const dynamic = 'force-dynamic';

async function context() {
  const userDb = await createClient();
  const { data: auth } = await userDb.auth.getUser();
  if (!auth.user) return null;
  const { data: memberships, error } = await userDb.from('tenant_members').select('tenant_id,role,tenants(plan,website,active)');
  if (error) throw error;
  const member = (memberships ?? []).find((row) => row.role === 'owner') ?? (memberships ?? []).find((row) => row.role === 'editor') ?? memberships?.[0];
  if (!member) return null;
  const tenant = member.tenants as unknown as { plan: string; website: unknown; active: boolean } | null;
  if (!tenant?.active) return null;
  return { userDb, admin: createAdminClient(), tenantId: member.tenant_id as string, role: member.role as string, plan: tenant.plan, website: mergeWebsite(tenant.website) };
}

function failure(error: unknown) {
  return Response.json({ error: error instanceof Error ? error.message : 'Opération impossible.' }, { status: 400 });
}

export async function GET() {
  try {
    const ctx = await context();
    if (!ctx) return Response.json({ error: 'Accès refusé.' }, { status: 403 });
    const [models, versions, site, revisions] = await Promise.all([
      ctx.userDb.from('templates').select('id,name,description').eq('kind', 'website'),
      ctx.userDb.from('template_versions').select('template_id,version,renderer,minimum_plan,section_order,design,status,created_at').eq('status', 'published'),
      ctx.userDb.from('sites').select('draft,published,template_id,template_version').eq('tenant_id', ctx.tenantId).maybeSingle(),
      ctx.userDb.from('site_revisions').select('id,content,created_at,template_id,template_version').eq('tenant_id', ctx.tenantId).order('id', { ascending: false }).limit(20),
    ]);
    for (const result of [models, versions, site, revisions]) if (result.error) throw result.error;
    const storedDrafts = [site.data?.draft, site.data?.published] as Record<string, unknown>[];
    const mediaPaths = [...new Set([ctx.website, ...storedDrafts.filter(Boolean)].flatMap((record) => [record.logo, record.agentPhoto, record.heroImage, record.heroVideo]).filter((value): value is string => typeof value === 'string' && value.startsWith(`${ctx.tenantId}/site/`)))];
    const signedMedia = Object.fromEntries(await Promise.all(mediaPaths.map(async (path) => [path, (await ctx.admin.storage.from('haven-media').createSignedUrl(path, 3600)).data?.signedUrl ?? ''])));
    return Response.json({
      models: (models.data ?? []).map((model) => ({ ...model, versions: (versions.data ?? []).filter((v) => v.template_id === model.id).map((v) => ({ number: v.version, layout: v.renderer, minimum: v.minimum_plan, order: v.section_order, design: v.design, status: 'Publié', date: v.created_at })) })).filter((model) => model.versions.length),
      draft: site.data?.draft && Object.keys(site.data.draft).length ? site.data.draft : null,
      published: site.data?.published && Object.keys(site.data.published).length ? site.data.published : null,
      history: (revisions.data ?? []).map((r) => ({ id: String(r.id), date: r.created_at, site: r.content })),
      website: ctx.website,
      plan: ctx.plan,
      signedMedia,
    });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    const ctx = await context();
    if (!ctx || !['owner', 'editor'].includes(ctx.role)) return Response.json({ error: 'Accès refusé.' }, { status: 403 });
    const body = await request.json() as { action?: string; draft?: Record<string, unknown> };
    if (!['draft', 'publish'].includes(body.action ?? '')) throw new Error('Action inconnue.');
    if (!body.draft || typeof body.draft !== 'object' || Array.isArray(body.draft)) throw new Error('Brouillon invalide.');
    if (JSON.stringify(body.draft).length > 100_000) throw new Error('Brouillon trop volumineux.');
    const model = String(body.draft.model ?? '');
    const version = Number((body.draft.version as { number?: number } | undefined)?.number);
    if (!model || !Number.isInteger(version) || version < 1) throw new Error('Version de modèle invalide.');
    const { data: template, error: templateError } = await ctx.admin.from('template_versions').select('renderer,minimum_plan,section_order,design,status').eq('template_id', model).eq('version', version).maybeSingle();
    if (templateError) throw templateError;
    if (!template || !isLayout(template.renderer)) throw new Error('Version de modèle introuvable.');
    if (body.action === 'publish' && (template.status !== 'published' || plans.indexOf(ctx.plan as typeof plans[number]) < plans.indexOf(template.minimum_plan))) throw new Error('Ce modèle n’est pas publié ou n’est pas disponible pour votre offre.');
    const safeDraft = { ...body.draft, model, version: { number: version, layout: template.renderer, minimum: template.minimum_plan, order: template.section_order, design: template.design, status: template.status === 'published' ? 'Publié' : 'Archivé' } };
    const { data: existing, error: siteError } = await ctx.admin.from('sites').select('draft,template_id,template_version,site_type').eq('tenant_id', ctx.tenantId).maybeSingle();
    if (siteError) throw siteError;
    if (!existing) {
      const { error } = await ctx.admin.from('sites').insert({ tenant_id: ctx.tenantId, slug: ctx.tenantId, draft: safeDraft });
      if (error) throw error;
    } else {
      const { error } = await ctx.admin.from('sites').update({ draft: safeDraft }).eq('tenant_id', ctx.tenantId);
      if (error) throw error;
    }
    if (body.action === 'publish') {
      const { error } = await ctx.userDb.rpc('publish_haven_site', { target: ctx.tenantId, model, revision: version, expected_draft: safeDraft, visibility: true });
      if (error) throw error;
      const field = (key: string, limit: number) => typeof body.draft?.[key] === 'string' ? (body.draft[key] as string).slice(0, limit) : '';
      const media = (key: string) => {
        const value = field(key, 2048);
        if (!value) return '';
        if (value.startsWith(`${ctx.tenantId}/site/`)) return value;
        if (mediaURL(value)) return value;
        try { const url = new URL(value); if (url.protocol === 'https:' && !url.username && !url.password) return url.href; } catch { /* Invalid URL. */ }
        throw new Error('URL de média invalide. Utilisez HTTPS, un visuel du modèle ou un média importé dans le CRM.');
      };
      const settings = body.draft.settings && typeof body.draft.settings === 'object' && !Array.isArray(body.draft.settings) ? body.draft.settings as Record<string, unknown> : {};
      const requestedSections = sanitizeSections(body.draft.sections);
      // Publishing a model must never silently drop settings the agent made in
      // the "Personnalisation" tab: those live in tenants.website, while the
      // Studio draft is loaded from the sites table and may not carry them. So a
      // field the draft leaves empty keeps its already-saved value (`|| ctx.website.*`)
      // rather than overwriting it with ''. To clear a logo/photo/hero, use the
      // media manager in the Personnalisation tab.
      const next = {
        ...ctx.website,
        title: field('title', 90) || ctx.website.title,
        tagline: field('tagline', 180) || ctx.website.tagline,
        bio: field('bio', 2000) || ctx.website.bio,
        accent: field('accent', 7) || ctx.website.accent,
        primary: field('primary', 7) || ctx.website.primary,
        secondary: field('secondary', 7) || ctx.website.secondary,
        seoTitle: field('seoTitle', 80) || ctx.website.seoTitle,
        seoDescription: field('seoDescription', 200) || ctx.website.seoDescription,
        background: field('background', 7) || ctx.website.background,
        foreground: field('foreground', 7) || ctx.website.foreground,
        font: field('font', 40) || ctx.website.font,
        logo: media('logo') || ctx.website.logo,
        heroImage: media('heroImage') || ctx.website.heroImage,
        agentPhoto: media('agentPhoto') || ctx.website.agentPhoto,
        heroVideo: media('heroVideo') || ctx.website.heroVideo,
        sections: requestedSections.length ? requestedSections : (ctx.website.sections.length ? ctx.website.sections : template.section_order),
        layout: template.renderer, templateId: model, enabled: typeof settings.enabled === 'boolean' ? settings.enabled : ctx.website.enabled,
        contact: typeof settings.contact === 'boolean' ? settings.contact : ctx.website.contact,
        visits: typeof settings.visits === 'boolean' ? settings.visits : ctx.website.visits,
        sellers: typeof settings.sellers === 'boolean' ? settings.sellers : ctx.website.sellers,
        autoTask: typeof settings.autoTask === 'boolean' ? settings.autoTask : ctx.website.autoTask,
        showPhone: typeof settings.showPhone === 'boolean' ? settings.showPhone : ctx.website.showPhone,
        showEmail: typeof settings.showEmail === 'boolean' ? settings.showEmail : ctx.website.showEmail,
      };
      const { error: syncError } = await ctx.admin.from('tenants').update({ website: next }).eq('id', ctx.tenantId);
      if (syncError) throw syncError;
      // Publishing the full website puts it back online; the micropage is kept.
      if (existing?.site_type === 'micropage') {
        const { error: typeError } = await ctx.userDb.rpc('haven_set_site_type', { target: ctx.tenantId, kind: 'website' });
        if (typeError) throw typeError;
      }
    }
    return Response.json({ ok: true });
  } catch (error) { return failure(error); }
}
