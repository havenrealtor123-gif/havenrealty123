import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { createClient } from '../../../lib/supabase/server';
import { createAdminClient } from '../../../lib/supabase/admin';
import { submitContact } from './actions';

/**
 * Public storefront. The tenant's published listings and site identity are
 * served without an account through SECURITY DEFINER functions (anon-granted);
 * photos are signed with the service-role client (the only one that can reach
 * Storage). The look reuses the prototype's website stylesheets — site.css (the
 * base theme) + templates.css (the five models) — applied to the same `.hw-*`
 * markup, themed by `data-haven-layout` which carries the agent's chosen model.
 * Everything is rendered on the server; no prototype runtime or localStorage is
 * involved.
 */

type SiteMeta = {
  name: string;
  title: string;
  tagline: string;
  bio: string;
  accent: string;
  layout: string;
  seoTitle: string;
  seoDescription: string;
  contact: boolean;
  visits: boolean;
  sellers: boolean;
  showPhone: boolean;
  showEmail: boolean;
  phone: string;
  email: string;
};

type Property = {
  id: string;
  address: string;
  city: string;
  transaction: string;
  price: number;
  surface: number | null;
  bedrooms: number | null;
  type: string;
  description: string;
};

const BUCKET = 'haven-media';
const LAYOUTS = new Set(['prestige', 'luxury', 'modern', 'minimal', 'corporate']);

// ---------------------------------------------------------------------------
// Icons — exact paths from the prototype icon set (public/assets/js/app.js).
// ---------------------------------------------------------------------------
const ICONS: Record<string, string> = {
  home: '<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/>',
  building: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h2m4 0h2M8 11h2m4 0h2M8 15h2m4 0h2M10 21v-3h4v3"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  dollar: '<path d="M12 2v20m5-16H9a4 4 0 0 0 0 8h6a4 4 0 0 1 0 8H6" transform="translate(0 -1)"/>',
  heart: '<path d="M20.8 8.6c0 4.2-8.8 10-8.8 10S3.2 12.8 3.2 8.6a4.8 4.8 0 0 1 8.8-2.5 4.8 4.8 0 0 1 8.8 2.5z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  phone: '<path d="m5 3 4 5-2 3a13 13 0 0 0 6 6l3-2 5 4c-1 3-4 3-6 2C7 18 3 12 3 6c0-2 1-3 2-3z"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0z"/><circle cx="12" cy="10" r="2"/>',
  bed: '<path d="M3 18V7m18 11V11M3 15h18M6 11V8h5v3m2 0V8h5v3M3 11h18"/>',
  size: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
  shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z"/><path d="m8 12 3 3 5-6"/>',
};

function Ico({ name, sm = false }: { name: string; sm?: boolean }) {
  return (
    <svg
      className={sm ? 'ico sm' : 'ico'}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICONS[name] ?? ICONS.home }}
    />
  );
}

// ---------------------------------------------------------------------------
// Static presentational content (ported from the prototype storefront).
// ---------------------------------------------------------------------------
const HERO_COPY: Record<string, [string, string] | null> = {
  prestige: null,
  luxury: ['L’art de vivre autrement.', 'Découvrez une sélection de propriétés de caractère.'],
  modern: ['Trouvez votre futur chez-vous.', 'Acheter, louer ou investir.'],
  minimal: ['Un lieu, une histoire.', 'Des biens choisis avec soin.'],
  corporate: ['L’expertise au service de vos projets.', 'Vente, location et estimation.'],
};
const DEFAULT_H1 = 'L’immobilier à la hauteur de vos aspirations.';
const DEFAULT_SUB = 'Un nouveau chapitre commence avec le bon partenaire.';
const PLACEHOLDER_TAGLINE = 'Votre projet immobilier commence ici.';

const SERVICES: [string, string, string][] = [
  ['home', 'Vendre un bien', 'Une stratégie de mise en marché adaptée à votre propriété.'],
  ['search', 'Acheter un bien', 'Trouvez un lieu qui correspond à votre vie et à vos ambitions.'],
  ['building', 'Louer un bien', 'Découvrez des logements disponibles adaptés à votre quotidien.'],
  ['dollar', 'Financer votre projet', 'Préparez vos démarches et échangez sur votre budget.'],
];
const REVIEWS: [string, string][] = [
  ['Un accompagnement clair', 'Chaque étape est expliquée, du premier rendez-vous à la signature.'],
  ['Une approche personnalisée', 'Un projet immobilier mérite du temps et une attention particulière.'],
  ['Une relation de confiance', 'La transparence et la disponibilité sont au cœur de notre démarche.'],
];
const ARTICLES: [string, string, string][] = [
  ['ACHAT', 'Les étapes essentielles avant d’acheter', 'Définissez votre budget et vos critères prioritaires avant de commencer les visites.'],
  ['VENTE', 'Bien préparer la vente de votre maison', 'Rassemblez les informations relatives au bien et préparez les documents utiles.'],
  ['LIFESTYLE', 'Trouver le quartier qui vous correspond', 'Identifiez les services, les transports et les lieux qui comptent au quotidien.'],
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const eur = (n: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(Number(n) || 0);
const priceLabel = (p: Property) => eur(p.price) + (p.transaction === 'Location' ? ' / mois' : '');
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
const brandSvg =
  '<svg viewBox="0 0 42 42" fill="none"><path d="M4 35V13L21 3l17 10v22H25V20h-8v15Z" stroke="currentColor" stroke-width="2"/><path d="M4 13l17 10 17-10M21 3v20" stroke="#b78d48" stroke-width="2"/></svg>';

export async function generateMetadata({ params }: PageProps<'/vitrine/[tenant]'>): Promise<Metadata> {
  const { tenant } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc('haven_public_site_meta', { target: tenant });
  const meta = (data ?? null) as SiteMeta | null;
  if (!meta) return { title: 'Nos biens — Haven' };
  return {
    title: meta.seoTitle.trim() || `${meta.title} — Nos biens`,
    description: meta.seoDescription.trim() || undefined,
  };
}

async function listThumbs(
  admin: ReturnType<typeof createAdminClient>,
  tenant: string,
  ids: string[],
): Promise<Map<string, string>> {
  const thumb = new Map<string, string>();
  if (ids.length === 0) return thumb;
  const found = await Promise.all(
    ids.map(async (id) => {
      const { data: files } = await admin.storage
        .from(BUCKET)
        .list(`${tenant}/properties/${id}`, { limit: 1, sortBy: { column: 'name', order: 'asc' } });
      const file = (files ?? []).find((f) => f.id !== null);
      return file ? { id, path: `${tenant}/properties/${id}/${file.name}` } : null;
    }),
  );
  const paths = found.filter((x): x is { id: string; path: string } => x !== null);
  if (paths.length === 0) return thumb;
  const { data: signed } = await admin.storage.from(BUCKET).createSignedUrls(
    paths.map((x) => x.path),
    3600,
  );
  (signed ?? []).forEach((s, i) => {
    if (s.signedUrl) thumb.set(paths[i].id, s.signedUrl);
  });
  return thumb;
}

async function listPhotos(admin: ReturnType<typeof createAdminClient>, tenant: string, id: string): Promise<string[]> {
  const { data: files } = await admin.storage
    .from(BUCKET)
    .list(`${tenant}/properties/${id}`, { limit: 20, sortBy: { column: 'name', order: 'asc' } });
  const paths = (files ?? []).filter((f) => f.id !== null).map((f) => `${tenant}/properties/${id}/${f.name}`);
  if (paths.length === 0) return [];
  const { data: signed } = await admin.storage.from(BUCKET).createSignedUrls(paths, 3600);
  return (signed ?? []).map((s) => s.signedUrl).filter((u): u is string => Boolean(u));
}

// ---------------------------------------------------------------------------
// Presentational fragments
// ---------------------------------------------------------------------------
function Editorial({ className }: { className?: string }) {
  return (
    <div
      className={`hw-editorial${className ? ' ' + className : ''}`}
      style={{ ['--fallback' as string]: "url('/assets/website/architecture.svg')" } as React.CSSProperties}
    />
  );
}

function Specs({ p, big = false }: { p: Property; big?: boolean }) {
  return (
    <div className={big ? 'hw-specs big' : 'hw-specs'}>
      {p.bedrooms != null ? (
        <span>
          <Ico name="bed" /> {p.bedrooms} {big ? 'chambres' : 'ch.'}
        </span>
      ) : null}
      {p.surface != null ? (
        <span>
          <Ico name="size" /> {p.surface} m²
        </span>
      ) : null}
      <span>
        <Ico name="building" /> {p.type}
      </span>
    </div>
  );
}

function PropertyCard({ p, tenant, thumb, contact }: { p: Property; tenant: string; thumb?: string; contact: boolean }) {
  const detail = `/vitrine/${tenant}?view=detail&id=${encodeURIComponent(p.id)}`;
  return (
    <article className="hw-property">
      <div className="hw-property-image">
        <a href={detail} aria-label={`Voir ${p.address}`}>
          {thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumb} alt={p.address} />
          ) : (
            <Editorial />
          )}
        </a>
        <span className="hw-tag">{p.transaction === 'Location' ? 'À louer' : 'À vendre'}</span>
      </div>
      <div className="hw-property-body">
        <span className="hw-location">
          <Ico name="pin" /> {p.city}
        </span>
        <h3>
          <a href={detail}>{p.address}</a>
        </h3>
        <Specs p={p} />
        <div className="hw-property-bottom">
          <strong>{priceLabel(p)}</strong>
          {contact ? (
            <a className="hw-text-link" href={detail}>
              Détails <Ico name="arrow" />
            </a>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function Header({ tenant, title, contact, phone }: { tenant: string; title: string; contact: boolean; phone: string }) {
  const home = `/vitrine/${tenant}`;
  const props = `${home}?view=properties`;
  return (
    <header className="hw-header">
      <div className="hw-top hw-wrap">
        <a className="hw-brand" href={home}>
          <span dangerouslySetInnerHTML={{ __html: brandSvg }} />
          <span>
            {title}
            <small>REAL ESTATE</small>
          </span>
        </a>
        <nav className="hw-nav" aria-label="Navigation principale">
          <a href={home}>Accueil</a>
          <details>
            <summary>
              Propriétés <span>⌄</span>
            </summary>
            <div>
              <a href={props}>Toutes les propriétés</a>
              <a href={`${props}&transaction=Vente`}>Acheter</a>
              <a href={`${props}&transaction=Location`}>Louer</a>
              <a href={`${props}&layout=list`}>Vue liste</a>
            </div>
          </details>
          <a href={`${home}#services`}>Services</a>
          <a href={`${home}#about`}>À propos</a>
          {contact ? <a href={`${home}#contact`}>Contact</a> : null}
        </nav>
        <div className="hw-header-actions">
          {phone ? (
            <a className="hw-phone" href={`tel:${phone.replace(/[^+\d]/g, '')}`}>
              <Ico name="phone" /> {phone}
            </a>
          ) : null}
        </div>
      </div>
    </header>
  );
}

function Footer({ meta, tenant, city }: { meta: SiteMeta; tenant: string; city: string }) {
  const home = `/vitrine/${tenant}`;
  const props = `${home}?view=properties`;
  return (
    <>
      <section className="hw-cta">
        <div className="hw-wrap hw-cta-inner">
          <div>
            <span className="hw-eyebrow">FAISONS CONNAISSANCE</span>
            <h2>
              Et si votre prochaine adresse
              <br />
              commençait ici ?
            </h2>
          </div>
          <a className="hw-btn gold" href={meta.contact ? `${home}#contact` : props}>
            {meta.contact ? 'Contactez-moi' : 'Découvrir les biens'} <span aria-hidden="true">↗</span>
          </a>
        </div>
      </section>
      <footer className="hw-footer hw-wrap">
        <div className="hw-footer-grid">
          <div>
            <a className="hw-brand" href={home}>
              <span dangerouslySetInnerHTML={{ __html: brandSvg }} />
              <span>
                {meta.title}
                <small>REAL ESTATE</small>
              </span>
            </a>
            <p>{meta.bio || 'Un accompagnement immobilier à votre mesure.'}</p>
          </div>
          <div>
            <h4>Explorer</h4>
            <a href={props}>Les propriétés</a>
            <a href={`${home}#services`}>Nos services</a>
            <a href={`${home}#about`}>Votre agent</a>
          </div>
          <div>
            <h4>Informations</h4>
            {meta.contact ? <a href={`${home}#contact`}>Contact</a> : null}
            <a href={props}>Catalogue</a>
          </div>
          <div>
            <h4>Restons en contact</h4>
            {meta.phone ? <a href={`tel:${meta.phone.replace(/[^+\d]/g, '')}`}>{meta.phone}</a> : null}
            {meta.email ? <a href={`mailto:${meta.email}`}>{meta.email}</a> : null}
            {city ? <p>{city}</p> : null}
          </div>
        </div>
        <div className="hw-footer-bottom">
          <span>
            © {new Date().getFullYear()} {meta.title}
          </span>
          <span>Propulsé par Haven</span>
        </div>
      </footer>
    </>
  );
}

function Banner({ eyebrow, title, desc, home }: { eyebrow: string; title: string; desc?: string; home: string }) {
  return (
    <section className="hw-banner">
      <div className="hw-wrap">
        <span className="hw-eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {desc ? <p>{desc}</p> : null}
        <a href={home}>Accueil</a> <span> / {title}</span>
      </div>
    </section>
  );
}

function ContactSection({
  meta,
  tenant,
  properties,
  preselect,
  sentOk,
  errCode,
}: {
  meta: SiteMeta;
  tenant: string;
  properties: Property[];
  preselect: string;
  sentOk: boolean;
  errCode: string;
}) {
  const kinds = ['Contact', ...(meta.visits ? ['Visite'] : []), ...(meta.sellers ? ['Vente / estimation'] : [])];
  return (
    <section id="contact" className="hw-section hw-wrap hw-contact">
      <div>
        <span className="hw-eyebrow">UN PREMIER ÉCHANGE</span>
        <h2>Comment puis-je vous aider ?</h2>
        {meta.bio ? <p>{meta.bio}</p> : <p>Votre agent est à votre écoute pour votre projet immobilier.</p>}
        {meta.phone ? (
          <p>
            <Ico name="phone" />{' '}
            <a href={`tel:${meta.phone.replace(/[^+\d]/g, '')}`}>{meta.phone}</a>
          </p>
        ) : null}
        {meta.email ? (
          <p>
            <Ico name="mail" /> <a href={`mailto:${meta.email}`}>{meta.email}</a>
          </p>
        ) : null}
      </div>
      <div className="hw-detail-box">
        <h3>Envoyer une demande</h3>
        {sentOk ? (
          <p className="hw-notice">Merci, votre message a bien été envoyé. L’agence vous recontactera rapidement.</p>
        ) : null}
        {errCode === 'champs' ? (
          <p className="hw-notice">Merci d’indiquer votre nom, un email valide et un message.</p>
        ) : null}
        {errCode === '1' ? <p className="hw-notice">Une erreur est survenue. Réessayez.</p> : null}
        <form action={submitContact} className="hw-detail-buttons" style={{ gap: 12 }}>
          <input type="hidden" name="tenant" value={tenant} />
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }}
          />
          <input name="name" placeholder="Votre nom" required className="hw-field" />
          <input name="email" type="email" placeholder="Votre email" required className="hw-field" />
          <input name="phone" placeholder="Votre téléphone (facultatif)" className="hw-field" />
          <select name="kind" defaultValue={preselect ? 'Visite' : 'Contact'} className="hw-field">
            {kinds.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          {properties.length > 0 ? (
            <select name="property" defaultValue={preselect} className="hw-field">
              <option value="">Demande générale (aucun bien précis)</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.address} — {p.city}
                </option>
              ))}
            </select>
          ) : null}
          <textarea name="message" placeholder="Votre message" required rows={4} maxLength={2000} className="hw-field" />
          <button type="submit" className="hw-btn gold">
            Envoyer ma demande <span aria-hidden="true">↗</span>
          </button>
        </form>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default async function VitrinePage({ params, searchParams }: PageProps<'/vitrine/[tenant]'>) {
  const { tenant } = await params;
  const sp = await searchParams;
  const view = one(sp.view);
  const sent = one(sp.sent);
  const errCode = one(sp.error);
  const bien = one(sp.bien);

  const supabase = await createClient();

  const { data: name } = await supabase.rpc('haven_public_tenant', { target: tenant });
  if (!name) notFound();
  const tenantName = name as string;

  const { data: metaData } = await supabase.rpc('haven_public_site_meta', { target: tenant });
  const meta = (metaData ?? null) as SiteMeta | null;

  if (!meta) {
    return (
      <main style={{ maxWidth: 640, margin: '0 auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
        <h1 style={{ marginBottom: 8 }}>{tenantName}</h1>
        <p style={{ color: '#666' }}>Ce site est actuellement désactivé. Revenez bientôt.</p>
      </main>
    );
  }

  const layout = LAYOUTS.has(meta.layout) ? meta.layout : 'prestige';
  const accent = /^#[0-9a-f]{6}$/i.test(meta.accent) && meta.accent.toLowerCase() !== '#3568e8' ? meta.accent : '';
  const appStyle = (accent ? { ['--hw-gold' as string]: accent } : {}) as React.CSSProperties;
  const title = meta.title.trim() || tenantName;
  const home = `/vitrine/${tenant}`;

  const { data: listData } = await supabase.rpc('haven_public_listings', { target: tenant });
  const allProps = (listData ?? []) as Property[];
  const cities = [...new Set(allProps.map((p) => p.city).filter(Boolean))];
  const heroCity = cities[0] ?? '';

  const admin = createAdminClient();

  // Build the body of the chosen view.
  let body: React.ReactNode;

  if (view === 'detail') {
    const id = one(sp.id);
    const p = allProps.find((x) => x.id === id);
    if (!p) {
      body = (
        <>
          <Banner eyebrow="ANNONCE" title="Ce bien n’est pas disponible" desc="Il est peut-être vendu ou n’est plus publié." home={home} />
          <div className="hw-section hw-wrap">
            <a className="hw-btn gold" href={`${home}?view=properties`}>
              Retour aux propriétés <span aria-hidden="true">↗</span>
            </a>
          </div>
        </>
      );
    } else {
      const photos = await listPhotos(admin, tenant, p.id);
      body = (
        <>
          <Banner eyebrow="DÉTAIL DE LA PROPRIÉTÉ" title={p.address} desc={p.city} home={home} />
          <section className="hw-section hw-wrap hw-detail">
            <div>
              <div className="hw-gallery">
                <div className="hw-gallery-main">
                  {photos[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photos[0]} alt={p.address} />
                  ) : (
                    <Editorial />
                  )}
                </div>
              </div>
              {photos.length > 1 ? (
                <div className="hw-thumbs">
                  {photos.map((url, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <button key={i} type="button" aria-label={`Image ${i + 1}`} aria-pressed={i === 0}>
                      <img src={url} alt="" />
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="hw-detail-description">
                <span className="hw-eyebrow">À PROPOS DE CE BIEN</span>
                <h2>Découvrez la propriété</h2>
                <p>{p.description || 'Description détaillée disponible sur demande auprès de votre agent.'}</p>
                <Specs p={p} big />
                <h3>Localisation</h3>
                <p>
                  {p.address}, {p.city}
                </p>
              </div>
            </div>
            <aside className="hw-detail-side">
              <div className="hw-detail-box">
                <span className="hw-eyebrow">{p.transaction === 'Location' ? 'À LOUER' : 'À VENDRE'}</span>
                <h2>{priceLabel(p)}</h2>
                <p>{p.address}</p>
                <div className="hw-detail-buttons">
                  {meta.visits ? (
                    <a className="hw-btn gold" href={`${home}?bien=${encodeURIComponent(p.id)}#contact`}>
                      Demander une visite <span aria-hidden="true">↗</span>
                    </a>
                  ) : null}
                  {meta.contact ? (
                    <a className="hw-btn outline" href={`${home}?bien=${encodeURIComponent(p.id)}#contact`}>
                      Contacter mon agent <span aria-hidden="true">↗</span>
                    </a>
                  ) : null}
                </div>
              </div>
              <div className="hw-detail-box">
                <span className="hw-eyebrow">VOTRE AGENT</span>
                <div className="hw-detail-agent">
                  <span className="hw-initials">
                    {title
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join('')
                      .toUpperCase()}
                  </span>
                  <div>
                    <h3>{title}</h3>
                    <p>{heroCity || 'Agent immobilier'}</p>
                  </div>
                </div>
                {meta.phone ? (
                  <a href={`tel:${meta.phone.replace(/[^+\d]/g, '')}`}>
                    <Ico name="phone" sm /> {meta.phone}
                  </a>
                ) : null}
                {meta.email ? (
                  <a href={`mailto:${meta.email}`}>
                    <Ico name="mail" sm /> {meta.email}
                  </a>
                ) : null}
              </div>
            </aside>
          </section>
        </>
      );
    }
  } else if (view === 'properties') {
    const q = one(sp.q).trim().toLowerCase();
    const fTransaction = one(sp.transaction);
    const fType = one(sp.type);
    const fBeds = Number(one(sp.beds)) || 0;
    const fMax = Number(one(sp.max)) || 0;
    const sort = one(sp.sort) || 'recent';
    const display = one(sp.layout) === 'list' ? 'list' : 'grid';

    let list = allProps.filter(
      (p) =>
        (!q || [p.address, p.city].join(' ').toLowerCase().includes(q)) &&
        (!fTransaction || p.transaction === fTransaction) &&
        (!fType || p.type === fType) &&
        (!fMax || Number(p.price) <= fMax) &&
        (!fBeds || (p.bedrooms ?? 0) >= fBeds),
    );
    if (sort === 'low') list = [...list].sort((a, b) => a.price - b.price);
    if (sort === 'high') list = [...list].sort((a, b) => b.price - a.price);

    const thumbs = await listThumbs(admin, tenant, list.map((p) => p.id));
    const field: React.CSSProperties = {};

    body = (
      <>
        <Banner eyebrow="NOTRE CATALOGUE" title="Trouvez votre prochain bien" desc="Des propriétés sélectionnées pour vous." home={home} />
        <section className="hw-wrap hw-section hw-listing">
          <form className="hw-filter" method="get">
            <input type="hidden" name="view" value="properties" />
            <label>
              Ville ou adresse
              <input name="q" defaultValue={one(sp.q)} placeholder="Ville, adresse…" style={field} />
            </label>
            <label>
              Transaction
              <select name="transaction" defaultValue={fTransaction}>
                <option value="">Toutes</option>
                <option>Vente</option>
                <option>Location</option>
              </select>
            </label>
            <label>
              Type
              <select name="type" defaultValue={fType}>
                <option value="">Tous</option>
                <option>Maison</option>
                <option>Condo</option>
                <option>Townhouse</option>
                <option>Appartement</option>
              </select>
            </label>
            <label>
              Prix max (€)
              <input type="number" min="0" name="max" defaultValue={one(sp.max)} placeholder="Sans limite" />
            </label>
            <label>
              Chambres min.
              <select name="beds" defaultValue={one(sp.beds)}>
                <option value="">Toutes</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}+
                  </option>
                ))}
              </select>
            </label>
            <button className="hw-btn gold" type="submit">
              <Ico name="search" /> Rechercher
            </button>
          </form>
          <div className="hw-list-toolbar">
            <span>{list.length} bien(s) trouvé(s)</span>
            <div>
              <a className="hw-view-btn" aria-pressed={display === 'grid'} href={`${home}?view=properties`}>
                Grille
              </a>
              <a className="hw-view-btn" aria-pressed={display === 'list'} href={`${home}?view=properties&layout=list`}>
                Liste
              </a>
            </div>
          </div>
          <div className={`hw-results ${display}`}>
            {list.length === 0 ? (
              <div className="hw-empty">
                <div className="hw-empty-icon">
                  <Ico name="home" />
                </div>
                <h3>Aucun bien correspondant.</h3>
                <p>Modifiez les filtres ou découvrez toutes les propriétés.</p>
                <a className="hw-btn outline" href={`${home}?view=properties`}>
                  Toutes les propriétés <span aria-hidden="true">↗</span>
                </a>
              </div>
            ) : (
              list.map((p) => (
                <PropertyCard key={p.id} p={p} tenant={tenant} thumb={thumbs.get(p.id)} contact={meta.contact} />
              ))
            )}
          </div>
        </section>
      </>
    );
  } else {
    // ---- Home --------------------------------------------------------------
    const featured = allProps.slice(0, 4);
    const thumbs = await listThumbs(admin, tenant, featured.map((p) => p.id));
    const copy = HERO_COPY[layout];
    const customTagline = meta.tagline && meta.tagline !== PLACEHOLDER_TAGLINE;
    const heroH1 = customTagline ? meta.tagline : copy ? copy[0] : DEFAULT_H1;
    const heroSub = copy ? copy[1] : DEFAULT_SUB;
    const preselect = featured.concat(allProps).find((p) => p.id === bien)?.id ?? allProps.find((p) => p.id === bien)?.id ?? '';
    const milestones: [string, string | number, string][] = [
      ['home', allProps.length, 'Biens disponibles'],
      ['pin', cities.length, 'Secteurs couverts'],
      ['shield', '100%', 'Accompagnement personnalisé'],
      ['heart', '01', 'Interlocuteur dédié'],
    ];

    body = (
      <>
        <section className="hw-hero">
          <video autoPlay muted loop playsInline poster="/assets/website/hero-poster.png" preload="metadata">
            <source src="/assets/website/hero.mp4" type="video/mp4" />
          </video>
          <div className="hw-hero-shade" />
          <div className="hw-hero-content">
            <span className="hw-hero-agent">
              {title} {heroCity ? <i /> : null} {heroCity}
            </span>
            <h1>{heroH1}</h1>
            <p>{heroSub}</p>
            <div className="hw-actions hw-hero-actions">
              {meta.contact ? (
                <a className="hw-btn gold" href={`${home}#contact`}>
                  Contactez-moi <span aria-hidden="true">↗</span>
                </a>
              ) : null}
              <a className="hw-btn white-outline" href={`${home}?view=properties`}>
                Voir les propriétés <span aria-hidden="true">↗</span>
              </a>
            </div>
            {layout === 'modern' ? (
              <form className="haven-hero-search" method="get" action={home}>
                <input type="hidden" name="view" value="properties" />
                <input name="q" placeholder="Ville, adresse ou mot-clé" aria-label="Ville, adresse ou mot-clé" />
                <button className="hw-btn gold" type="submit">
                  Rechercher
                </button>
              </form>
            ) : null}
          </div>
        </section>

        <section className="hw-wrap hw-overlap" id="services">
          <div className="hw-services-grid">
            {SERVICES.map(([ic, n, d], i) => (
              <article className="hw-service" key={n}>
                <div className="hw-service-top">
                  <span>0{i + 1}</span>
                  <Ico name={ic} />
                </div>
                <h3>{n}</h3>
                <p>{d}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="hw-section hw-wrap hw-about" id="about">
          <div>
            <span className="hw-eyebrow">VOTRE PARTENAIRE IMMOBILIER</span>
            <h2>Un accompagnement à la hauteur de votre projet.</h2>
            <p>{meta.bio || 'Je vous accompagne à chaque étape de votre projet immobilier, avec attention et transparence.'}</p>
            <div className="hw-actions">
              <a className="hw-btn outline" href={`${home}?view=properties`}>
                Voir les biens <span aria-hidden="true">↗</span>
              </a>
              {meta.contact ? (
                <a className="hw-btn gold" href={`${home}#contact`}>
                  Me contacter <span aria-hidden="true">↗</span>
                </a>
              ) : null}
            </div>
            <div className="hw-agent-signature">
              <strong>{title}</strong>
              <span>Agent immobilier{heroCity ? ` · ${heroCity}` : ''}</span>
            </div>
          </div>
          <div className="hw-agent-frame">
            <div className="hw-agent-placeholder" aria-label="Photo de l’agent non fournie">
              <span>Photo de l’agent à personnaliser</span>
            </div>
          </div>
        </section>

        <div className="hw-milestones">
          <div className="hw-wrap hw-milestone-grid">
            {milestones.map(([ic, v, n]) => (
              <div key={n}>
                <Ico name={ic} />
                <strong>{v}</strong>
                <span>{n}</span>
              </div>
            ))}
          </div>
        </div>

        <section className="hw-section hw-wrap">
          <div className="hw-section-head">
            <span className="hw-eyebrow">SÉLECTION IMMOBILIÈRE</span>
            <h2>Propriétés en vedette</h2>
            <p>Découvrez les biens sélectionnés et publiés par votre agent.</p>
          </div>
          {featured.length ? (
            <div className="hw-featured">
              <div>
                <PropertyCard p={featured[0]} tenant={tenant} thumb={thumbs.get(featured[0].id)} contact={meta.contact} />
              </div>
              <div className="hw-featured-side">
                {featured.slice(1).map((p) => (
                  <PropertyCard key={p.id} p={p} tenant={tenant} thumb={thumbs.get(p.id)} contact={meta.contact} />
                ))}
              </div>
            </div>
          ) : (
            <div className="hw-empty">
              <div className="hw-empty-icon">
                <Ico name="home" />
              </div>
              <h3>Aucune annonce disponible pour le moment.</h3>
              <p>Les annonces apparaissent ici dès que l’agent les publie dans Haven CRM.</p>
            </div>
          )}
          <div className="hw-center">
            <a className="hw-btn outline" href={`${home}?view=properties`}>
              Toutes les propriétés <span aria-hidden="true">↗</span>
            </a>
          </div>
        </section>

        {cities.length ? (
          <section className="hw-section hw-wrap">
            <div className="hw-section-head">
              <span className="hw-eyebrow">TROUVEZ VOTRE QUARTIER</span>
              <h2>Des lieux où il fait bon vivre</h2>
              <p>Explorez les secteurs couverts par votre agent immobilier.</p>
            </div>
            <div className="hw-neighborhood-grid">
              {cities.slice(0, 5).map((c) => (
                <a className="hw-neighborhood" key={c} href={`${home}?view=properties&q=${encodeURIComponent(c)}`}>
                  <Editorial />
                  <div>
                    <h3>{c}</h3>
                    <span>{allProps.filter((p) => p.city === c).length} biens · Explorer ↗</span>
                  </div>
                </a>
              ))}
            </div>
          </section>
        ) : null}

        <section className="hw-section hw-cream">
          <div className="hw-wrap">
            <div className="hw-section-head">
              <span className="hw-eyebrow">UN PARCOURS SIMPLE</span>
              <h2>Comment ça marche ?</h2>
              <p>Un premier échange, des solutions concrètes et un accompagnement jusqu’à la signature.</p>
            </div>
            <div className="hw-work-grid">
              {[
                ['calendar', 'Premier rendez-vous'],
                ['search', 'Trouver le bon bien'],
                ['check', 'Concrétiser votre projet'],
              ].map(([ic, n], i) => (
                <div key={n}>
                  <span className="hw-step">0{i + 1}</span>
                  <Ico name={ic} />
                  <h3>{n}</h3>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="hw-section hw-sand">
          <div className="hw-wrap">
            <div className="hw-section-head">
              <span className="hw-eyebrow">NOS ENGAGEMENTS</span>
              <h2>Une relation qui fait la différence</h2>
            </div>
            <div className="hw-review-grid">
              {REVIEWS.map(([n, d]) => (
                <article key={n}>
                  <span className="hw-stars" aria-hidden="true">
                    ★★★★★
                  </span>
                  <h3>{n}</h3>
                  <p>{d}</p>
                  <small>Engagement de service</small>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="hw-section hw-wrap">
          <div className="hw-section-head">
            <span className="hw-eyebrow">CONSEILS IMMOBILIERS</span>
            <h2>Le journal immobilier</h2>
          </div>
          <div className="hw-blog-grid">
            {ARTICLES.map(([k, t, d]) => (
              <article key={t}>
                <Editorial />
                <div>
                  <span className="hw-eyebrow">{k}</span>
                  <h3>{t}</h3>
                  <p>{d}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {meta.contact ? (
          <ContactSection
            meta={meta}
            tenant={tenant}
            properties={allProps}
            preselect={preselect}
            sentOk={sent === '1'}
            errCode={errCode}
          />
        ) : null}
      </>
    );
  }

  return (
    <>
      <link rel="stylesheet" href="/assets/website/site.css" precedence="haven-site" />
      <link rel="stylesheet" href="/assets/website/templates.css" precedence="haven-site" />
      <style href="haven-vitrine-fields" precedence="haven-site">
        {'.hw-site .hw-field{border:1px solid var(--hw-line);background:#fff;color:#202832;padding:11px 10px;font:inherit;font-size:14px;width:100%;border-radius:0}'}
      </style>
      <script dangerouslySetInnerHTML={{ __html: "document.body.classList.add('hw-site')" }} />
      <div id="app" data-haven-layout={layout} style={appStyle}>
        <Header tenant={tenant} title={title} contact={meta.contact} phone={meta.phone} />
        <main id="hw-main">{body}</main>
        <Footer meta={meta} tenant={tenant} city={heroCity} />
      </div>
    </>
  );
}
