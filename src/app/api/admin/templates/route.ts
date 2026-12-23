import { createAdminClient } from '../../../../lib/supabase/admin';
import { requireAdmin, errorResponse, assertRole, isSuper } from '../../../../lib/admin/authz';

export const dynamic = 'force-dynamic';

const STATUS_FR: Record<string, string> = { draft: 'Brouillon', published: 'Publié', archived: 'Archivé' };

/**
 * Website-template catalogue for the admin "Modèles de sites web" panel, read
 * from Supabase (templates + template_versions), with per-template usage
 * (which agents' sites currently use it). Superadmin only, matching the panel.
 */
export async function GET() {
  try {
    const caller = await requireAdmin();
    assertRole(isSuper(caller.role));
    const db = createAdminClient();

    const [tpl, ver, sites, tenants] = await Promise.all([
      db.from('templates').select('id,name,description').eq('kind', 'website'),
      db.from('template_versions').select('template_id,version,renderer,minimum_plan,section_order,status,created_at'),
      db.from('sites').select('tenant_id,template_id,template_version'),
      db.from('tenants').select('id,company,name,website'),
    ]);
    const err = [tpl, ver, sites, tenants].find((r) => r.error);
    if (err?.error) throw new Error(err.error.message);

    const label = new Map((tenants.data ?? []).map((t) => [t.id, t.company || t.name || '—']));
    const usedBy = new Map<string, string[]>();
    for (const s of sites.data ?? []) {
      if (!s.template_id) continue;
      const list = usedBy.get(s.template_id) ?? [];
      list.push(label.get(s.tenant_id) ?? '—');
      usedBy.set(s.template_id, list);
    }
    for (const tenant of tenants.data ?? []) {
      if ((sites.data ?? []).some((site) => site.tenant_id === tenant.id && site.template_id)) continue;
      const website = tenant.website as { templateId?: string } | null;
      if (!website?.templateId) continue;
      const list = usedBy.get(website.templateId) ?? [];
      list.push(label.get(tenant.id) ?? '—');
      usedBy.set(website.templateId, list);
    }

    const versionsByTemplate = new Map<string, { number: number; layout: string; order: string[]; minimum: string; status: string; date: string; usedBy: string[] }[]>();
    for (const v of ver.data ?? []) {
      const list = versionsByTemplate.get(v.template_id) ?? [];
      list.push({
        number: v.version,
        layout: v.renderer,
        order: v.section_order ?? [],
        minimum: v.minimum_plan,
        status: STATUS_FR[v.status] ?? v.status,
        date: v.created_at,
        usedBy: (sites.data ?? []).filter((site) => site.template_id === v.template_id && site.template_version === v.version).map((site) => label.get(site.tenant_id) ?? '—'),
      });
      versionsByTemplate.set(v.template_id, list);
    }

    const templates = (tpl.data ?? []).map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      versions: (versionsByTemplate.get(t.id) ?? []).sort((a, b) => a.number - b.number),
      usedBy: usedBy.get(t.id) ?? [],
    }));

    return Response.json({ templates });
  } catch (err) {
    return errorResponse(err);
  }
}
