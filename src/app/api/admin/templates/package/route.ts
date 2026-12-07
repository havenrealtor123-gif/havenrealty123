import { createAdminClient } from '../../../../../lib/supabase/admin';
import { AdminError, assertRole, errorResponse, isSuper, requireAdmin } from '../../../../../lib/admin/authz';
import { defaultDesign, exportHtml, importHtml, validatePackage } from '../../../../../lib/templates/package';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const caller = await requireAdmin();
    assertRole(isSuper(caller.role));
    const params = new URL(request.url).searchParams;
    const id = params.get('id');
    const version = Number(params.get('version'));
    if (!id || !Number.isInteger(version) || version < 1) throw new AdminError(400, 'Modèle ou version invalide.');
    const db = createAdminClient();
    const [tpl, ver] = await Promise.all([
      db.from('templates').select('id,name,description').eq('id', id).single(),
      db.from('template_versions').select('version,renderer,minimum_plan,section_order,design').eq('template_id', id).eq('version', version).single(),
    ]);
    if (tpl.error || ver.error || !tpl.data || !ver.data) throw new AdminError(404, 'Version introuvable.');
    const pkg = validatePackage({ format: 'haven-template-v1', id: tpl.data.id, name: tpl.data.name, description: tpl.data.description,
      renderer: ver.data.renderer, minimumPlan: ver.data.minimum_plan, sectionOrder: ver.data.section_order,
      design: Object.keys(ver.data.design ?? {}).length ? ver.data.design : defaultDesign(ver.data.renderer),
    });
    return new Response(exportHtml(pkg), { headers: { 'content-type': 'text/html; charset=utf-8', 'content-disposition': `attachment; filename="haven-modele-${pkg.id}-v${version}.html"`, 'cache-control': 'no-store' } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const caller = await requireAdmin();
    assertRole(isSuper(caller.role));
    const form = await request.formData();
    const file = form.get('file');
    const mode = form.get('mode');
    const target = String(form.get('target') ?? '');
    if (!(file instanceof File) || file.size < 1 || file.size > 200_000 || !file.name.toLowerCase().endsWith('.html')) throw new AdminError(400, 'Choisissez un fichier HTML HAVEN de moins de 200 Ko.');
    if (mode !== 'new' && mode !== 'version') throw new AdminError(400, 'Mode d’import invalide.');
    let pkg;
    try { pkg = importHtml(await file.text()); } catch (error) { throw new AdminError(400, error instanceof Error ? error.message : 'Fichier invalide.'); }
    const db = createAdminClient();
    const id = mode === 'new' ? pkg.id : target;
    if (!id) throw new AdminError(400, 'Sélectionnez le modèle à remplacer.');
    if (mode === 'new') {
      const { data: existing } = await db.from('templates').select('id').eq('id', id).maybeSingle();
      if (existing) throw new AdminError(409, 'Cet identifiant existe déjà. Choisissez un autre identifiant dans le fichier ou importez une nouvelle version.');
      const { error } = await db.from('templates').insert({ id, name: pkg.name, description: pkg.description });
      if (error) throw new AdminError(400, error.message);
    } else {
      const { data: existing } = await db.from('templates').select('id').eq('id', id).maybeSingle();
      if (!existing) throw new AdminError(404, 'Modèle cible introuvable.');
    }
    const { data: latest, error: latestError } = await db.from('template_versions').select('version').eq('template_id', id).order('version', { ascending: false }).limit(1).maybeSingle();
    if (latestError) throw latestError;
    const version = (latest?.version ?? 0) + 1;
    const { error: insertError } = await db.from('template_versions').insert({ template_id: id, version, renderer: pkg.renderer, minimum_plan: pkg.minimumPlan, section_order: pkg.sectionOrder, design: pkg.design, status: 'draft' });
    if (insertError) {
      if (mode === 'new') await db.from('templates').delete().eq('id', id);
      throw new AdminError(400, insertError.message);
    }
    await db.from('audit_events').insert({ actor: caller.userId, action: 'template.import', target: `${id} v${version}` });
    return Response.json({ id, version, message: `Modèle importé comme brouillon v${version}. Publiez-le après vérification.` });
  } catch (error) { return errorResponse(error); }
}
