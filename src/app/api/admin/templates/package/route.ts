import { createAdminClient } from '../../../../../lib/supabase/admin';
import { AdminError, assertRole, errorResponse, isSuper, requireAdmin } from '../../../../../lib/admin/authz';
import { defaultDesign, exportHtml, importHtml, validatePackage } from '../../../../../lib/templates/package';
import { buildTemplateArchive, readTemplateArchive, renameTemplateArchive } from '../../../../../lib/templates/archive';
import { templateSlug, importCandidate } from '../../../../../lib/templates/import-identity';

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
    const archivePath = (ver.data.design as { archivePath?: string } | null)?.archivePath;
    const archive = archivePath
      ? await db.storage.from('haven-template-packages').download(archivePath)
      : null;
    if (archive?.error) throw new AdminError(500, archive.error.message);
    const bytes = archive?.data ? Buffer.from(await archive.data.arrayBuffer()) : await buildTemplateArchive(pkg);
    return new Response(new Uint8Array(bytes), { headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="haven-modele-${pkg.id}-v${version}.zip"`, 'cache-control': 'no-store' } });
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
    const newName = String(form.get('name') ?? '').trim();
    if (newName.length > 60) throw new AdminError(400, 'Le nom du modèle ne doit pas dépasser 60 caractères.');
    if (!(file instanceof File) || file.size < 1 || file.size > 20_000_000 || !/\.(zip|html)$/i.test(file.name)) throw new AdminError(400, 'Choisissez un ZIP HAVEN de moins de 20 Mo.');
    if (mode !== 'new' && mode !== 'version') throw new AdminError(400, 'Mode d’import invalide.');
    let pkg;
    let archive: Awaited<ReturnType<typeof readTemplateArchive>> | null = null;
    try {
      if (file.name.toLowerCase().endsWith('.zip')) {
        archive = await readTemplateArchive(Buffer.from(await file.arrayBuffer()), file.name);
        pkg = validatePackage(archive.manifest);
      } else pkg = importHtml(await file.text());
    } catch (error) { throw new AdminError(400, error instanceof Error ? error.message : 'Fichier invalide.'); }
    const db = createAdminClient();
    let id = mode === 'new' ? (newName ? templateSlug(newName) : pkg.id) : target;
    if (!id) throw new AdminError(400, mode === 'new' ? 'Le nom du modèle doit contenir au moins une lettre ou un chiffre.' : 'Sélectionnez le modèle à faire évoluer.');
    if (mode === 'new') {
      const base = id;
      // Reserve the identity with INSERT: concurrent imports cannot overwrite a model.
      for (let attempt = 1; attempt <= 100; attempt++) {
        id = importCandidate(base, attempt);
        const { error } = await db.from('templates').insert({ id, name: newName || pkg.name, description: pkg.description });
        if (!error) break;
        if (error.code !== '23505') throw new AdminError(400, error.message);
        if (attempt === 100) throw new AdminError(409, 'Choisissez un autre nom pour ce nouveau modèle.');
      }
      pkg = { ...pkg, id, name: newName || pkg.name };
    } else {
      const { data: existing, error } = await db.from('templates').select('id,name,description').eq('id', id).maybeSingle();
      if (error) throw new AdminError(400, error.message);
      if (!existing) throw new AdminError(404, 'Modèle cible introuvable.');
      pkg = { ...pkg, id, name: existing.name, description: existing.description };
    }
    const { data: latest, error: latestError } = await db.from('template_versions').select('version').eq('template_id', id).order('version', { ascending: false }).limit(1).maybeSingle();
    if (latestError) {
      if (mode === 'new') await db.from('templates').delete().eq('id', id);
      throw latestError;
    }
    const version = (latest?.version ?? 0) + 1;
    const { error: insertError } = await db.from('template_versions').insert({ template_id: id, version, renderer: pkg.renderer, minimum_plan: pkg.minimumPlan, section_order: pkg.sectionOrder, design: pkg.design, status: 'draft' });
    if (insertError) {
      if (mode === 'new') await db.from('templates').delete().eq('id', id);
      throw new AdminError(400, insertError.message);
    }
    if (archive) {
      try {
        const archivePath = `${id}/v${version}/source.zip`;
        const normalized = await renameTemplateArchive(archive.normalized, pkg);
        const upload = await db.storage.from('haven-template-packages').upload(archivePath, normalized, { contentType: 'application/zip', upsert: false });
        if (upload.error) throw upload.error;
        const assetUrls: Record<string, string> = {};
        for (const [name, data] of Object.entries(archive.assets)) {
          const assetPath = `${id}/v${version}/${name.split('/').at(-1)}`;
          const mime = name.endsWith('.mp4') ? 'video/mp4' : name.endsWith('.png') ? 'image/png' : 'image/svg+xml';
          const uploaded = await db.storage.from('haven-template-assets').upload(assetPath, data, { contentType: mime, upsert: false });
          if (uploaded.error) throw uploaded.error;
          assetUrls[name] = db.storage.from('haven-template-assets').getPublicUrl(assetPath).data.publicUrl;
        }
        const css = archive.customCss.replace(/url\(\s*(['"]?)(?:(?:\.\.\/|\.\/)*assets\/website\/|(?:\.\.\/|\.\/)*)?(hero-poster\.png|architecture\.svg)\1\s*\)/gi,
          (_match, _quote, filename: string) => `url("${assetUrls[`assets/website/${filename}`] ?? ''}")`);
        const design = { ...pkg.design, customCss: css, pages: archive.pages, archivePath,
          heroVideoUrl: assetUrls['assets/website/hero.mp4'], heroPosterUrl: assetUrls['assets/website/hero-poster.png'] };
        const saved = await db.from('template_versions').update({ design }).eq('template_id', id).eq('version', version);
        if (saved.error) throw saved.error;
      } catch (error) {
        await db.from('template_versions').delete().eq('template_id', id).eq('version', version);
        if (mode === 'new') await db.from('templates').delete().eq('id', id);
        await db.storage.from('haven-template-packages').remove([`${id}/v${version}/source.zip`]);
        await db.storage.from('haven-template-assets').remove(['hero.mp4', 'hero-poster.png', 'architecture.svg'].map(name => `${id}/v${version}/${name}`));
        throw new AdminError(400, error instanceof Error ? error.message : 'Import impossible.');
      }
    }
    await db.from('audit_events').insert({ actor: caller.userId, action: 'template.import', target: `${id} v${version}` });
    return Response.json({ id, version, message: `« ${pkg.name} » (${id}) importé comme brouillon v${version}. Publiez-le après vérification.` });
  } catch (error) { return errorResponse(error); }
}
