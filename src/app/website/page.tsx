import './workspace.css';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { createAdminClient } from '../../lib/supabase/admin';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, Card, Badge, Avatar, Empty, StatCard } from '../../lib/ui/primitives';
import { ConfirmForm, FileDrop, SubmitButton } from '../../components/form-controls';
import { listThumbs } from '../vitrine/[tenant]/listing-photos';
import { Ico } from '../../lib/ui/icons';
import { PropertyThumb } from '../../components/property-thumb';
import { money, dateFmt } from '../../lib/ui/format';
import { getAgentLocale } from '../../lib/ui/locale';
import {
  mergeWebsite,
  effectiveSlug,
  primaryDomain,
  HOME_SECTIONS,
  type WebsiteConfig,
} from './constants';
import {
  saveWebsiteIdentity,
  togglePublishWebsite,
  uploadSiteMedia,
  removeSiteMedia,
} from './actions';
import { StatusActions } from './status-actions';
import { DomainsPanel } from './domains-panel';
import { StudioMount } from './studio-mount';
import { SectionEditor } from './section-editor';
import { ThemePaletteForm } from './theme-palette-form';
import { Tabs } from './tabs';
import { ModelsTab } from './models-tab';
import { SearchTab } from './search-tab';
import { features } from '../../lib/mls/flags';

export const metadata: Metadata = { title: 'Mon site web — Haven' };

type Prop = { id: string; address: string; city: string; price: number; transaction: string; status: string; published: boolean };
type Inq = { id: string; kind: string; property_id: string | null; created_at: string; lead_id: string };

const canPublish = (p: Prop) => p.status === 'Actif' || p.status === 'Sous contrat';

export default async function WebsitePage({ searchParams }: PageProps<'/website'>) {
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');

  const { tab: tabParam, ok: okParam, err: errParam, error: errorParam, type: typeParam } = await searchParams;
  const rawTab = Array.isArray(tabParam) ? tabParam[0] : tabParam;
  const tab =
    rawTab === 'domains' ? 'domains' : rawTab === 'studio' ? 'studio' : rawTab === 'perso' ? 'perso' : rawTab === 'modeles' ? 'modeles' : rawTab === 'recherche' ? 'recherche' : 'overview';
  const okFlag = Array.isArray(okParam) ? okParam[0] : okParam;
  const errFlag = Array.isArray(errParam) ? errParam[0] : errParam;

  const supabase = await createClient();
  const { currency } = await getAgentLocale();

  const { data: memberships } = await supabase.from('tenant_members').select('tenant_id, role, tenants(name, website, plan)');
  type Membership = { tenant_id: string; role: string; tenants: { name: string; website: unknown; plan: string } | null };
  const tenants = (memberships ?? []) as unknown as Membership[];
  const space = tenants.find((m) => m.role === 'owner') ?? tenants[0];

  if (!space) {
    return (
      <AppShell active="website" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
        <PageHead title="Mon site web" desc="Gérez votre vitrine immobilière et les demandes de vos visiteurs." />
        <section className="card">
          <Empty>Aucun espace de travail n’est associé à ce compte.</Empty>
        </section>
      </AppShell>
    );
  }

  const tenantId = space.tenant_id;
  const open = await features(createAdminClient(), tenantId);
  const search = open.property_search || open.mls_connect;
  const company = space.tenants?.name ?? shell.company;
  const plan = space.tenants?.plan ?? 'Standard';
  const config: WebsiteConfig = mergeWebsite(space.tenants?.website);
  const canEdit = space.role === 'owner' || space.role === 'editor';
  const vitrineHref = `/vitrine/${tenantId}`;

  const header = (
    <PageHead
      title="Mon site web"
      desc="Gérez votre vitrine immobilière et les demandes de vos visiteurs."
      actions={
        <a className="btn primary" href={vitrineHref} target="_blank" rel="noreferrer">
          <Ico name="external" /> Ouvrir mon site
        </a>
      }
    />
  );

  // --- Modèles de site tab --------------------------------------------------
  if (tab === 'modeles') {
    return (
      <AppShell active="website" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
        {header}
        <Tabs tab={tab} search={search} />
        <ModelsTab tenant={tenantId} company={company} plan={plan} config={config} canEdit={canEdit} type={typeParam === 'micropage' || typeParam === 'website' ? typeParam : undefined} />
      </AppShell>
    );
  }

  // --- Studio tab -----------------------------------------------------------
  if (tab === 'studio') {
    return (
      <AppShell active="website" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
        {header}
        <Tabs tab={tab} search={search} />
        <StudioMount tenant={tenantId} plan={plan} config={config} agentName={shell.displayName} canEdit={canEdit} />
      </AppShell>
    );
  }

  // --- Personnalisation tab -------------------------------------------------
  if (tab === 'perso') {
    const admin = createAdminClient();
    const sign = async (p: string) =>
      p ? (await admin.storage.from('haven-media').createSignedUrl(p, 3600)).data?.signedUrl ?? '' : '';
    const [logoUrl, agentPhotoUrl, heroImageUrl, heroVideoUrl] = await Promise.all([
      sign(config.logo),
      sign(config.agentPhoto),
      sign(config.heroImage),
      sign(config.heroVideo),
    ]);

    const NOTICE: Record<string, string> = {
      theme: 'Thème enregistré.',
      sections: 'Sections mises à jour.',
      media: 'Média mis à jour.',
      droits: 'Vous n’avez pas les droits d’édition sur ce site.',
      type: 'Type de média inconnu.',
      fichier: 'Sélectionnez un fichier.',
      taille: 'Fichier trop volumineux.',
      save: 'Enregistrement impossible. Vérifiez vos droits et réessayez.',
      resolution: 'Image trop petite. Utilisez au moins 1200 × 600 px pour l’image d’accueil, 600 × 700 px pour la photo de l’agent et 160 × 60 px pour un logo.',
      format: 'Format non pris en charge.',
      upload: 'Téléversement impossible. Réessayez.',
    };
    const notice = okFlag ? { ok: true, text: NOTICE[okFlag] ?? 'Enregistré.' } : errFlag ? { ok: false, text: NOTICE[errFlag] ?? 'Une erreur est survenue.' } : null;

    const mediaCard = (
      kind: string,
      title: string,
      desc: string,
      accept: string,
      current: string,
      url: string,
      isVideo = false,
    ) => (
      <Card id={kind} title={title} sub={desc}>
        {url ? (
          <div className={`site-media ${kind}`}>
            {isVideo ? (
              <video src={url} muted controls playsInline preload="metadata" aria-label={title} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt="" />
            )}
          </div>
        ) : (
          <p className="small muted site-media-none">
            <Ico name="image" sm /> Aucun fichier : le modèle affiche son visuel par défaut.
          </p>
        )}
        <form action={uploadSiteMedia} className="stack">
          <input type="hidden" name="kind" value={kind} />
          <FileDrop compact name="file" accept={accept} required disabled={!canEdit} label={url ? 'Choisir un autre fichier' : 'Choisir un fichier'} hint="ou glissez-le ici" />
          <div className="inline site-media-actions">
            <SubmitButton icon="plus" pendingLabel="Envoi…" disabled={!canEdit}>{url ? 'Remplacer' : 'Téléverser'}</SubmitButton>
          </div>
        </form>
        {current ? (
          <div className="site-media-remove">
            <ConfirmForm action={removeSiteMedia} fields={{ kind }} className="btn danger" disabled={!canEdit} title={`Retirer : ${title.toLowerCase()}`} text="Le fichier sera supprimé et votre site affichera le visuel du modèle." confirmLabel="Retirer le fichier">
              Retirer
            </ConfirmForm>
          </div>
        ) : null}
      </Card>
    );

    return (
      <AppShell active="website" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
        {header}
        <Tabs tab={tab} search={search} />
        {notice ? (
          <p className={`form-msg ${notice.ok ? 'ok' : 'error'}`} role={notice.ok ? 'status' : 'alert'}>{notice.text}</p>
        ) : null}

        <div className="grid two">
          <div className="stack">
            <ThemePaletteForm config={config} canEdit={canEdit} />

            <Card
              title="Sections de l’accueil"
              sub="Choisissez les sections affichées sur la page d’accueil et leur ordre. L’en-tête, les services et le formulaire de contact restent toujours présents."
            >
              <SectionEditor all={HOME_SECTIONS} current={config.sections} canEdit={canEdit} />
            </Card>
          </div>

          <div className="stack">
            {mediaCard('logo', 'Logo', 'Affiché dans l’en-tête et le pied de page du site public (PNG, JPG, WebP ou AVIF, ≥ 160 × 60 px, ≤ 2 Mo).', 'image/png,image/jpeg,image/webp,image/avif', config.logo, logoUrl)}
            {mediaCard('agent-photo', 'Photo de l’agent', 'Portrait affiché dans la section « À propos » et sur les fiches de biens (PNG, JPG, WebP ou AVIF, ≥ 600 × 700 px, ≤ 8 Mo).', 'image/png,image/jpeg,image/webp,image/avif', config.agentPhoto, agentPhotoUrl)}
            {mediaCard(
              'hero-image',
              'Image d’accueil',
              'Grande image en haut du site. Utilisée si aucune vidéo n’est définie (≥ 1200 × 600 px, ≤ 8 Mo).',
              'image/png,image/jpeg,image/webp,image/avif',
              config.heroImage,
              heroImageUrl,
            )}
            {mediaCard(
              'hero-video',
              'Vidéo d’accueil',
              'Vidéo de fond en haut du site (MP4 ou WebM, ≤ 40 Mo). Prioritaire sur l’image.',
              'video/mp4,video/webm',
              config.heroVideo,
              heroVideoUrl,
              true,
            )}
          </div>
        </div>
      </AppShell>
    );
  }

  // --- Search tab -----------------------------------------------------------
  if (tab === 'recherche' && search) {
    return (
      <AppShell active="website" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
        {header}
        <Tabs tab={tab} search={search} />
        <SearchTab tenant={tenantId} saved={okFlag === 'search'} />
      </AppShell>
    );
  }

  // --- Domains tab ----------------------------------------------------------
  if (tab === 'domains') {
    return (
      <AppShell active="website" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
        {header}
        <Tabs tab={tab} search={search} />
        <DomainsPanel config={config} company={company} plan={plan} canEdit={canEdit} vitrineHref={vitrineHref} />
      </AppShell>
    );
  }

  // --- Overview tab ---------------------------------------------------------
  const { data: propData, error: propError } = await supabase
    .from('properties')
    .select('id, address, city, price, transaction, status, published')
    .order('city');
  const properties = (propData ?? []) as Prop[];
  const published = properties.filter((p) => p.published && canPublish(p));
  const thumb = await listThumbs(createAdminClient(), tenantId, properties.map((p) => p.id));

  const { data: inqData, count: inquiryCount } = await supabase
    .from('inquiries')
    .select('id, kind, property_id, created_at, lead_id', { count: 'exact' })
    .order('created_at', { ascending: false })
    .limit(8);
  const inquiries = (inqData ?? []) as Inq[];

  const leadIds = [...new Set(inquiries.map((i) => i.lead_id).filter(Boolean))];
  const leadName = new Map<string, string>();
  if (leadIds.length) {
    const { data: leadData } = await supabase.from('leads').select('id, name').in('id', leadIds);
    for (const l of (leadData ?? []) as { id: string; name: string }[]) leadName.set(l.id, l.name);
  }
  const propAddress = new Map(properties.map((p) => [p.id, p.address]));

  // Website models the agent can choose from: the templates the platform admin
  // has published. RLS lets any authenticated member read the catalogue and its
  // published versions. One option per template (deduped), labelled by name.
  const { data: pubData } = await supabase
    .from('template_versions')
    .select('template_id, templates(name, kind)')
    .eq('status', 'published');
  type PubRow = { template_id: string; templates: { name: string; kind: string } | null };
  const modelNames = new Map<string, string>();
  for (const r of (pubData ?? []) as unknown as PubRow[]) {
    if (r.templates?.kind === 'micropage') continue;
    if (!modelNames.has(r.template_id)) modelNames.set(r.template_id, r.templates?.name ?? r.template_id);
  }
  const templateOptions = [...modelNames]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const publicName = config.title.trim() || company;
  const slug = effectiveSlug(config, company);

  return (
    <AppShell active="website" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      {header}
      <Tabs tab={tab} search={search} />

      {okFlag === 'identity' ? <p className="form-msg ok" role="status">Identité du site enregistrée.</p> : null}
      {errFlag === 'save' ? <p className="form-msg error" role="alert">Enregistrement impossible. Vérifiez vos droits et réessayez.</p> : null}
      {errorParam === 'publish' ? <p className="form-msg error" role="alert">Seuls les biens actifs ou sous contrat peuvent être publiés.</p> : null}
      {errorParam === 'mls' ? <p className="form-msg error" role="alert">Votre licence MLS ne permet pas de publier cette annonce sur votre site.</p> : null}
      {propError ? <p className="form-msg error" role="alert">Vos biens n’ont pas pu être chargés. Actualisez la page.</p> : null}

      {/* Site status */}
      <section className="site-hero" aria-label="État du site">
        <div className="grow">
          <Badge tone={config.enabled ? 'green' : 'gray'}>{config.enabled ? 'Site visible' : 'Site désactivé'}</Badge>
          <h2>{publicName}</h2>
          <p>{primaryDomain(config, company)}</p>
          <p className="small">Identifiant du site : {slug}</p>
        </div>
        <StatusActions enabled={config.enabled} vitrineHref={vitrineHref} canEdit={canEdit} />
      </section>

      {/* KPIs */}
      <div className="grid stat-cards four">
        <StatCard icon="building" value={published.length} label="Biens publiés" />
        <StatCard icon="home" tone="gold" value={published.filter((p) => p.transaction === 'Vente').length} label="À vendre" />
        <StatCard icon="lock" tone="cold" value={published.filter((p) => p.transaction === 'Location').length} label="À louer" />
        <StatCard icon="inbox" value={inquiryCount ?? inquiries.length} label="Demandes reçues" href="/inquiries" />
      </div>

      <div className="grid two">
        {/* Left column */}
        <div className="stack">
          <form className="card pad" action={saveWebsiteIdentity}>
            <div className="card-head">
              <div>
                <h2>Identité du site</h2>
                <p className="muted small">Ce que vos visiteurs lisent en premier.</p>
              </div>
            </div>
            <div className="form-grid">
              <div className="form-field">
                <label htmlFor="f-title">Nom affiché (facultatif)</label>
                <input id="f-title" name="title" type="text" maxLength={90} placeholder="Nom de l’agence" defaultValue={config.title} />
              </div>
              <div className="form-field">
                <span className="field-label">Adresse du site</span>
                <div className="v3-inline-domain">
                  <strong>{primaryDomain(config, company)}</strong>
                  <Link className="btn ghost" href="/website?tab=domains">
                    <Ico name="chevron" /> Gérer
                  </Link>
                </div>
              </div>
              <div className="form-field full">
                <label htmlFor="f-tagline">Accroche</label>
                <textarea id="f-tagline" name="tagline" required maxLength={180} defaultValue={config.tagline} />
              </div>
              <div className="form-field full">
                <label htmlFor="f-bio">Présentation de l’agent</label>
                <textarea id="f-bio" name="bio" maxLength={2000} rows={4} defaultValue={config.bio} />
              </div>
              <div className="form-field">
                <label htmlFor="f-template">Modèle de site</label>
                <select id="f-template" key={config.templateId} name="template" defaultValue={config.templateId} disabled={!canEdit}>
                  {templateOptions.length === 0 ? <option value={config.templateId}>Prestige</option> : null}
                  {templateOptions.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="f-accent">Couleur du site public</label>
                <input id="f-accent" className="color-field" name="accent" type="color" defaultValue={config.accent} />
              </div>
              <div className="form-field">
                <label htmlFor="f-seoTitle">Titre SEO (facultatif)</label>
                <input id="f-seoTitle" name="seoTitle" type="text" maxLength={80} defaultValue={config.seoTitle} />
              </div>
              <div className="form-field">
                <label htmlFor="f-publicPhone">Téléphone public</label>
                <input
                  id="f-publicPhone"
                  name="publicPhone"
                  type="tel"
                  maxLength={40}
                  placeholder="06 12 34 56 78"
                  defaultValue={config.publicPhone}
                />
              </div>
              <div className="form-field">
                <label htmlFor="f-publicEmail">E-mail public</label>
                <input id="f-publicEmail" name="publicEmail" type="email" maxLength={160} placeholder="contact@agence.com" defaultValue={config.publicEmail} />
              </div>
              <div className="form-field full">
                <label htmlFor="f-seoDescription">Description SEO (facultative)</label>
                <textarea id="f-seoDescription" name="seoDescription" maxLength={200} rows={2} defaultValue={config.seoDescription} />
              </div>
            </div>

            <hr className="divider" />
            <div className="profile-top">
              <Avatar name={shell.displayName} big />
              <div className="grow">
                <strong>{shell.displayName}</strong>
                <p className="small muted">Photo, logo et coordonnées issus du profil CRM.</p>
              </div>
              <Link className="btn ghost" href="/account#settings-form">
                <Ico name="edit" /> Modifier le profil
              </Link>
            </div>

            <hr className="divider" />
            <h2>Formulaires et coordonnées</h2>
            {(
              [
                ['contact', 'Formulaire de contact'],
                ['visits', 'Demandes de visite'],
                ['sellers', 'Demandes de vente / estimation'],
                ['autoTask', 'Créer une tâche de relance à chaque demande'],
                ['showPhone', 'Afficher le téléphone public'],
                ['showEmail', 'Afficher l’e-mail public'],
              ] as const
            ).map(([key, label]) => (
              <label className="list-row" key={key}>
                <span className="grow">{label}</span>
                <input type="checkbox" className="switch" name={key} defaultChecked={config[key]} />
              </label>
            ))}

            <div className="modal-actions">
              <SubmitButton icon="check" pendingLabel="Enregistrement…" disabled={!canEdit}>Enregistrer le site</SubmitButton>
            </div>
          </form>

          <Card
            title="Demandes reçues"
            action={
              <Link className="btn ghost" href="/inquiries">
                Toutes les demandes <Ico name="arrow" />
              </Link>
            }
          >
            {inquiries.length === 0 ? (
              <Empty>Aucune demande reçue depuis le site.</Empty>
            ) : (
              inquiries.map((q) => (
                <div className="list-row" key={q.id}>
                  <span className="kpi-icon">
                    <Ico name="mail" sm />
                  </span>
                  <div className="grow">
                    <strong>{leadName.get(q.lead_id) ?? 'Prospect'}</strong>
                    <div className="small muted">
                      {q.kind} · {q.property_id ? propAddress.get(q.property_id) ?? 'Bien retiré' : 'Contact général'}
                    </div>
                    <div className="tiny muted">{dateFmt(q.created_at)}</div>
                  </div>
                  {leadName.has(q.lead_id) ? (
                    <Link className="btn ghost" href={`/leads/${q.lead_id}`}>
                      Voir le lead <Ico name="chevron" />
                    </Link>
                  ) : (
                    <Badge tone="gray">Lead supprimé</Badge>
                  )}
                </div>
              ))
            )}
          </Card>
        </div>

        {/* Right column */}
        <div className="stack">
          <Card
            title="Catalogue public"
            sub="Publiez ou retirez les biens sans modifier leur statut commercial."
            action={
              <Link className="btn ghost" href="/properties">
                Propriétés <Ico name="arrow" />
              </Link>
            }
          >
            {properties.length === 0 ? (
              <Empty action={<Link className="btn primary" href="/properties/new"><Ico name="plus" /> Ajouter une propriété</Link>}>Aucun bien à publier pour l’instant.</Empty>
            ) : (
              properties.map((p) => {
                const isPub = p.published && canPublish(p);
                return (
                  <div className="list-row v2-catalog-row" key={p.id}>
                    <div className="thumb">
                      <PropertyThumb id={p.id} address={p.address} photo={thumb.get(p.id)} />
                    </div>
                    <div className="grow">
                      <Link className="strong" href={`/properties/${p.id}`}>
                        {p.address}
                      </Link>
                      <div className="small muted">
                        {money(Number(p.price), currency)}
                        {p.transaction === 'Location' ? ' / mois' : ''} · {p.transaction}
                      </div>
                      <div className="v2-pub-line">
                        <Badge tone={isPub ? 'green' : 'gray'}>{isPub ? 'Publié' : 'Non publié'}</Badge>
                      </div>
                    </div>
                    <form action={togglePublishWebsite}>
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="publish" value={String(!isPub)} />
                      <SubmitButton className="btn small-btn" icon={isPub ? 'x' : 'globe'} pendingLabel="Patientez…" disabled={!canEdit || (!isPub && !canPublish(p))}>
                        {isPub ? 'Dépublier' : 'Publier'}
                      </SubmitButton>
                    </form>
                  </div>
                );
              })
            )}
          </Card>

          <Card title="Tester un formulaire">
            <p className="muted small" style={{ marginBottom: 12 }}>
              Envoyez une demande depuis votre site. Le CRM crée ou retrouve le lead par e-mail et
              enregistre la demande liée au bien.
            </p>
            <a className="btn block" href={`${vitrineHref}?view=contact`} target="_blank" rel="noreferrer">
              <Ico name="external" /> Ouvrir le formulaire
            </a>
            <p className="tiny muted" style={{ marginTop: 12 }}>
              La demande est vraiment enregistrée dans votre CRM (Demandes et Leads). Supprimez-la après l’essai.
            </p>
          </Card>

          <Card title="Référencement et domaine">
            <p className="muted small">
              Le titre et la description SEO sont utilisés sur votre vitrine. Gérez les adresses de votre site dans
              l’onglet Domaines.
            </p>
            <div style={{ marginTop: 12 }}>
              <Link className="btn block" href="/website?tab=domains">
                <Ico name="globe" /> Gérer mes domaines
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
