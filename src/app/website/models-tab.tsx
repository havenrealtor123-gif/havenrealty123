import Link from 'next/link';
import { createClient } from '../../lib/supabase/server';
import { createAdminClient } from '../../lib/supabase/admin';
import { Badge, Card } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { plans, type Plan } from '../../core/catalog';
import { groupAreas, isMicropageLayout, MICROPAGE_LAYOUTS, listingTitle, placeLabel, sanitizeMicropage, smallPath, starterMicropage, type MicropageListing } from '../../core/micropage';
import { listThumbs } from '../vitrine/[tenant]/listing-photos';
import type { WebsiteConfig } from './constants';
import { allFonts } from '../vitrine/[tenant]/micropage-fonts';
import { MicropageEditor } from './micropage-editor';
import { SwitchSite } from './switch-site';

type Version = { template_id: string; version: number; renderer: string; minimum_plan: string; templates: { name: string; description: string | null; kind: string } | null };

/** "Modèles de site": the full website and the micropage side by side. Only one is online. */
export async function ModelsTab({ tenant, company, plan, config, canEdit, type }: {
  tenant: string; company: string; plan: string; config: WebsiteConfig; canEdit: boolean; type?: 'website' | 'micropage';
}) {
  const supabase = await createClient();
  const [versions, site, saved] = await Promise.all([
    supabase.from('template_versions').select('template_id, version, renderer, minimum_plan, templates(name, description, kind)').eq('status', 'published').order('version', { ascending: false }),
    supabase.from('sites').select('site_type').eq('tenant_id', tenant).maybeSingle(),
    supabase.from('micropages').select('draft, published, published_at').eq('tenant_id', tenant).maybeSingle(),
  ]);
  const online = (site.data as { site_type?: string } | null)?.site_type === 'micropage' ? 'micropage' : 'website';
  const shown = type ?? online;
  const latest = new Map<string, Version>();
  for (const row of (versions.data ?? []) as unknown as Version[]) if (!latest.has(row.template_id)) latest.set(row.template_id, row);
  const models = [...latest.values()].map((row) => ({
    id: row.template_id, name: row.templates?.name ?? row.template_id, description: row.templates?.description ?? '',
    kind: row.templates?.kind ?? 'website', layout: row.renderer, minimum: row.minimum_plan,
    available: plans.indexOf(plan as Plan) >= plans.indexOf(row.minimum_plan as Plan),
  }));

  const tabs = (
    <nav className="mpe-types" aria-label="Type de site">
      {([['website', 'Site web complet'], ['micropage', 'Site web Micropage']] as const).map(([key, label]) => (
        <Link key={key} href={`/website?tab=modeles&type=${key}`} aria-current={shown === key ? 'page' : undefined}>
          {label} {online === key ? <Badge tone="green">{config.enabled ? 'En ligne' : 'Sélectionné'}</Badge> : null}
        </Link>
      ))}
    </nav>
  );
  const disabled = config.enabled ? null : <p className="notice" role="status">Votre site est désactivé. Réactivez-le dans « Vue d’ensemble » pour qu’il soit visible.</p>;

  if (shown === 'website') {
    const websites = models.filter((model) => model.kind === 'website').sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    return (
      <>
        {tabs}
        {disabled}
        <Card title="Site web complet" sub="Un site de plusieurs pages, avec menu, services et catalogue."
          action={online === 'website' ? <Link className="btn primary" href="/website?tab=studio">Personnaliser dans le Studio</Link> : null}>
          {online === 'micropage' ? (
            <div className="mpe-switch">
              <p>Votre micropage est en ligne. Votre site web complet est conservé tel que vous l’avez laissé.</p>
              <div className="inline">
                {canEdit ? <SwitchSite tenant={tenant} kind="website" label="Remettre le site web complet en ligne" /> : null}
                <a className="btn" href={`/vitrine/${tenant}?apercu=site`} target="_blank" rel="noreferrer"><Ico name="eye" /> Aperçu</a>
                <Link className="btn" href="/website?tab=studio">Personnaliser dans le Studio</Link>
              </div>
            </div>
          ) : null}
          <div className="mpe-models">
            {websites.map((model) => (
              <article key={model.id} className={`mpe-model ${model.id === config.templateId ? 'is-chosen' : ''}`}>
                <span className="model-art" aria-hidden="true">{model.name.slice(0, 1)}</span>
                <h3>{model.name}</h3>
                {model.description ? <p className="small muted">{model.description}</p> : null}
                <div className="inline">
                  {model.id === config.templateId ? <Badge tone="green">Modèle choisi</Badge> : null}
                  <Badge tone={model.available ? 'gray' : 'amber'}>{model.available ? 'Inclus dans votre offre' : `Offre ${model.minimum}`}</Badge>
                </div>
              </article>
            ))}
            {websites.length ? null : <p className="muted">Aucun modèle publié pour le moment.</p>}
          </div>
        </Card>
      </>
    );
  }

  const row = saved.data as { draft?: Record<string, unknown>; published?: unknown; published_at?: string | null } | null;
  const content = row?.draft && Object.keys(row.draft).length ? sanitizeMicropage(row.draft, tenant) : starterMicropage(config, company, tenant);
  const { data } = await supabase.rpc('haven_public_micropage_listings', { target: tenant });
  const listings = (data ?? []) as MicropageListing[];
  const areas = groupAreas(listings, content.areas);
  const admin = createAdminClient();
  const small = new Map(content.handovers.flatMap((album) => album.photos.map((path) => [smallPath(path), path] as const)));
  const paths = [...new Set([content.photo, content.cover, ...areas.map((area) => area.image), ...small.keys()].filter(Boolean))];
  const [signed, thumbs] = await Promise.all([
    paths.length ? admin.storage.from('haven-media').createSignedUrls(paths, 3600) : null,
    listThumbs(admin, tenant, areas.map((area) => area.listings[0].id)),
  ]);
  const media = Object.fromEntries((signed?.data ?? []).flatMap((item) => (item.path && item.signedUrl ? [[small.get(item.path) ?? item.path, item.signedUrl]] : [])));
  const choices = models.filter((model) => model.kind === 'micropage' && isMicropageLayout(model.layout))
    .sort((a, b) => (MICROPAGE_LAYOUTS as readonly string[]).indexOf(a.layout) - (MICROPAGE_LAYOUTS as readonly string[]).indexOf(b.layout));
  return (
    <>
      {tabs}
      {disabled}
      {choices.length ? (
        <MicropageEditor
          tenant={tenant}
          canEdit={canEdit}
          online={online === 'micropage'}
          publishedAt={row?.published ? row.published_at ?? null : null}
          initial={{ ...content, templateId: choices.some((model) => model.id === content.templateId) ? content.templateId : choices[0].id }}
          pending={Boolean(row?.published) && JSON.stringify(sanitizeMicropage(row?.published, tenant)) !== JSON.stringify(content)}
          media={media}
          models={choices}
          fonts={allFonts}
          listings={listings.map((p) => ({ id: p.id, title: listingTitle(p), place: placeLabel(p) }))}
          areas={areas.map((area) => ({ key: area.key, name: area.name, count: area.listings.length, fallback: thumbs.get(area.listings[0].id) ?? '' }))}
        />
      ) : <Card title="Site web Micropage"><p className="muted">Aucun modèle de micropage n’est disponible pour le moment.</p></Card>}
    </>
  );
}
