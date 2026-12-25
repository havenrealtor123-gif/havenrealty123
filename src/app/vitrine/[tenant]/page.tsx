import { Fragment } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PublishedSiteContent } from '../../../components/published-site-content';
import { StudioLivePreview } from '../../../components/studio-live-preview';
import { paletteText } from '../../../core/palette';
import { resolveHeroMedia } from '../../../core/hero-media';
import { sanitizeMicropage } from '../../../core/micropage';
import { createClient } from '../../../lib/supabase/server';
import { createAdminClient } from '../../../lib/supabase/admin';
import { submitContact } from './actions';
import { listPhotos, listThumbs } from './listing-photos';
import { formatPrice, formatSurface, translate } from '../../../core/i18n';
import { localeFrom, type AgentLocale } from '../../../lib/ui/format';
import { browserLang, initLang, siteLang, tr } from './lang';
import { loadMicropage, MicropageView } from './micropage';
import { readCriteria } from '../../../core/listing-search';
import type { MicropageListing } from '../../../core/micropage';
import { getMarketListing, marketNotice, noticesFor, searchPublic, siteSearch, type Notice } from '../../../lib/mls/market';
import { MlsError } from '../../../lib/mls/types';
import { visitorKey } from './visitor';
import { robotsFor } from './robots';
import { legacyQuery, ListedBy, MarketDetail, MlsNotices, SearchForm, SearchView, setNotices } from './property-search';
import { FavoriteButton, FavCount, FavoritesGrid, Gallery, MenuToggle, StorefrontOverlays } from './storefront-client';

/**
 * Public storefront. The tenant's published listings and site identity are
 * served without an account through SECURITY DEFINER functions (anon-granted);
 * photos are signed with the service-role client (the only one that can reach
 * Storage). The look reuses the prototype's website stylesheets — site.css (the
 * base theme) + templates.css (the five models) — applied to the same `.hw-*`
 * markup, themed by `data-haven-layout` which carries the agent's chosen model.
 * Pages are rendered on the server; only favorites and the photo gallery are
 * progressively enhanced on the client (storefront-client.tsx).
 */

type SiteMeta = {
  name: string;
  title: string;
  tagline: string;
  bio: string;
  accent: string;
  city: string;
  layout: string;
  background: string;
  foreground: string;
  font: string;
  logo: string;
  agentPhoto: string;
  heroImage: string;
  heroVideo: string;
  sections: string[];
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
  locale: AgentLocale; // currency and unit the agent enters amounts in
};

const BUCKET = 'haven-media';
const LAYOUTS = new Set(['prestige', 'luxury', 'modern', 'minimal', 'corporate']);

// ---------------------------------------------------------------------------
// Icons — exact paths from the prototype icon set (public/assets/js/app.js).
// ---------------------------------------------------------------------------
const ICONS: Record<string, string> = {
  home: '<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/>',
  building: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h2m4 0h2M8 11h2m4 0h2M8 15h2m4 0h2M10 21v-3h4v3"/>',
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
const ARTICLES: { k: string; t: string; body: string[] }[] = [
  {
    k: 'ACHAT',
    t: 'Les étapes essentielles avant d’acheter',
    body: [
      'Définissez votre budget et vos critères prioritaires avant de commencer les visites.',
      'Comparez les biens disponibles et notez les éléments importants : état général, emplacement et coûts futurs.',
      'Votre agent peut vous accompagner dans les échanges et la préparation de votre dossier.',
    ],
  },
  {
    k: 'VENTE',
    t: 'Bien préparer la vente de votre maison',
    body: [
      'Rassemblez les informations relatives au bien et préparez les documents utiles.',
      'Travaillez la présentation des pièces, les photos et la stratégie de diffusion.',
      'Demandez une estimation et construisez avec votre agent un calendrier de commercialisation.',
    ],
  },
  {
    k: 'LIFESTYLE',
    t: 'Trouver le quartier qui vous correspond',
    body: [
      'Identifiez les services, les transports et les lieux qui comptent au quotidien.',
      'Visitez les alentours à différents moments et comparez les distances.',
      'Échangez avec votre agent sur les secteurs qui répondent à vos besoins.',
    ],
  },
];
const FAQ: [string, string][] = [
  ['Comment prendre rendez-vous pour une visite ?', 'Ouvrez une annonce disponible et choisissez « Demander une visite ». Votre demande est transmise à l’agent.'],
  ['Comment publier mon bien à vendre ?', 'Contactez votre agent via le formulaire Vente / estimation pour présenter votre projet.'],
  ['Comment sauvegarder une propriété ?', 'Cliquez sur le cœur d’une annonce pour la retrouver dans « Mes favoris » sur ce navigateur.'],
  ['Pourquoi une annonce a-t-elle disparu ?', 'L’agent peut retirer une annonce ou modifier sa disponibilité depuis son CRM.'],
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const priceLabel = (p: Property) => formatPrice(Number(p.price) || 0, p.locale.currency, siteLang()) + (p.transaction === 'Location' ? tr(' / mois') : '');
const currencySymbol = (currency: string) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((part) => part.type === 'currency')?.value ?? currency;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
const brandSvg =
  '<svg viewBox="0 0 42 42" fill="none"><path d="M4 35V13L21 3l17 10v22H25V20h-8v15Z" stroke="currentColor" stroke-width="2"/><path d="M4 13l17 10 17-10M21 3v20" stroke="#b78d48" stroke-width="2"/></svg>';
const initials = (s: string) =>
  s
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase();

export async function generateMetadata({ params, searchParams }: PageProps<'/vitrine/[tenant]'>): Promise<Metadata> {
  const [{ tenant }, sp] = await Promise.all([params, searchParams]);
  const lang = await browserLang();
  const tr = (text: string) => translate(lang, text);
  const supabase = await createClient();
  const admin = createAdminClient();
  const { data: access } = await admin.from('sites').select('suspended').eq('tenant_id', tenant).maybeSingle();
  if (access?.suspended) {
    return { title: tr('Site temporairement indisponible — Haven') };
  }
  const { data } = await supabase.rpc('haven_public_site_meta', { target: tenant });
  const meta = (data ?? null) as SiteMeta | null;
  if (!meta) return { title: tr('Nos biens — Haven') };
  const { robots, alternates } = await robotsFor(admin, supabase, tenant, sp);
  const { data: micropage } = await supabase.rpc('haven_public_micropage', { target: tenant });
  const published = (micropage as { content?: unknown } | null)?.content;
  const agent = published ? sanitizeMicropage(published, tenant) : null;
  if (agent) return { robots, alternates, title: agent.name || meta.title, description: agent.intro || undefined };
  return {
    robots, alternates,
    title: meta.seoTitle.trim() || `${meta.title}${tr(' — Nos biens')}`,
    description: meta.seoDescription.trim() || undefined,
  };
}

/**
 * One representative photo per city for the "quartiers" cards: the first photo
 * of the first listing in each city, signed. Cities with no property photo are
 * simply absent (the card falls back to the editorial illustration).
 */
async function cityThumbs(
  admin: ReturnType<typeof createAdminClient>,
  tenant: string,
  cities: string[],
  allProps: Property[],
): Promise<Map<string, string>> {
  const reps = cities
    .map((c) => allProps.find((p) => p.city === c))
    .filter((p): p is Property => Boolean(p));
  const thumbs = await listThumbs(admin, tenant, reps.map((p) => p.id));
  const byCity = new Map<string, string>();
  for (const p of reps) {
    const url = thumbs.get(p.id);
    if (url) byCity.set(p.city, url);
  }
  return byCity;
}

// ---------------------------------------------------------------------------
// Shared presentational fragments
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
          <Ico name="bed" /> {p.bedrooms} {big ? tr(siteLang() === 'en' && p.bedrooms === 1 ? 'chambre' : 'chambres') : tr('ch.')}
        </span>
      ) : null}
      {p.surface != null ? (
        <span>
          <Ico name="size" /> {formatSurface(p.surface, p.locale.unit, siteLang())}
        </span>
      ) : null}
      <span>
        <Ico name="building" /> {tr(p.type)}
      </span>
    </div>
  );
}

function SectionHead({ eyebrow, title, desc }: { eyebrow: string; title: string; desc?: string }) {
  return (
    <div className="hw-section-head">
      <span className="hw-eyebrow">{eyebrow}</span>
      <h2>{title}</h2>
      {desc ? <p>{desc}</p> : null}
    </div>
  );
}

function Banner({ eyebrow, title, desc, home }: { eyebrow: string; title: string; desc?: string; home: string }) {
  return (
    <section className="hw-banner">
      <div className="hw-wrap">
        <span className="hw-eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {desc ? <p>{desc}</p> : null}
        <a href={home}>{tr('Accueil')}</a> <span> / {title}</span>
      </div>
    </section>
  );
}

function PropertyCard({ p, tenant, thumb, contact }: { p: Property; tenant: string; thumb?: string; contact: boolean }) {
  const detail = `/vitrine/${tenant}?view=detail&id=${encodeURIComponent(p.id)}`;
  return (
    <article className="hw-property" data-fav-id={p.id}>
      <div className="hw-property-image">
        <a href={detail} aria-label={tr('Voir {name}', { name: p.address })}>
          {thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumb} alt={p.address} />
          ) : (
            <Editorial />
          )}
        </a>
        <span className="hw-tag">{p.transaction === 'Location' ? tr('À louer') : tr('À vendre')}</span>
        <FavoriteButton tenant={tenant} id={p.id} lang={siteLang()} />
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
          <a className="hw-text-link" href={detail}>
            {tr('Détails')} <Ico name="arrow" />
          </a>
        </div>
        <ListedBy id={p.id} />
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Chrome
// ---------------------------------------------------------------------------
function Brand({ home, title, logo }: { home: string; title: string; logo: string }) {
  return (
    <a className="hw-brand" href={home}>
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt="" />
      ) : (
        <span dangerouslySetInnerHTML={{ __html: brandSvg }} />
      )}
      <span>
        {title}
        <small>REAL ESTATE</small>
      </span>
    </a>
  );
}

function Header({ tenant, title, meta, logo, navigation }: { tenant: string; title: string; meta: SiteMeta; logo: string; navigation?: { view: string; label: string; href?: string; children?: { view: string; label: string; href?: string }[] }[] }) {
  const home = `/vitrine/${tenant}`;
  const props = `${home}?view=properties`;
  const menu = Array.isArray(navigation) ? navigation.filter((item) => typeof item?.label === 'string' && typeof item?.view === 'string' && item.label.trim() && /^[a-z]+$/.test(item.view)) : [];
  return (
    <header className="hw-header">
      <div className="hw-top hw-wrap">
        <Brand home={home} title={title} logo={logo} />
        <MenuToggle lang={siteLang()} />
        <nav className="hw-nav" aria-label={tr('Navigation principale')}>
          {menu.length ? menu.map((item, index) => item.children?.length ? <details key={`${item.view}-${index}`}><summary>{tr(item.label)} <span>⌄</span></summary><div>{item.children.filter(child => typeof child.label === 'string' && typeof child.view === 'string' && /^[a-z]+$/.test(child.view)).map((child, childIndex) => <a key={childIndex} href={`${home}?view=${encodeURIComponent(child.view)}${child.href && /^(transaction=(Vente|Location)|layout=list)$/.test(child.href) ? '&' + child.href : ''}`}>{tr(child.label)}</a>)}</div></details> : <a key={`${item.view}-${index}`} href={item.view === 'home' ? home : `${home}?view=${encodeURIComponent(item.view)}`}>{tr(item.label)}</a>) : <>
          <a href={home}>{tr('Accueil')}</a>
          <details>
            <summary>
              {tr('Propriétés')} <span>⌄</span>
            </summary>
            <div>
              <a href={props}>{tr('Toutes les propriétés')}</a>
              <a href={`${props}&transaction=Vente`}>{tr('Acheter')}</a>
              <a href={`${props}&transaction=Location`}>{tr('Louer')}</a>
              <a href={`${props}&layout=list`}>{tr('Vue liste')}</a>
              <a href={`${home}?view=featured`}>{tr('Biens en vedette')}</a>
            </div>
          </details>
          <a href={`${home}?view=services`}>{tr('Services')}</a>
          <a href={`${home}?view=about`}>{tr('À propos')}</a>
          <details>
            <summary>
              {tr('Découvrir')} <span>⌄</span>
            </summary>
            <div>
              <a href={`${home}?view=neighborhoods`}>{tr('Quartiers')}</a>
              <a href={`${home}?view=testimonials`}>{tr('Témoignages')}</a>
              <a href={`${home}?view=blog`}>{tr('Blog')}</a>
              <a href={`${home}?view=faq`}>{tr('FAQ')}</a>
            </div>
          </details>
          {meta.contact ? <a href={`${home}?view=contact`} data-contact-trigger>{tr('Contact')}</a> : null}
          </>}
        </nav>
        <div className="hw-header-actions">
          <a className="hw-fav-link" href={`${home}?view=favorites`} aria-label={tr('Mes favoris')}>
            <Ico name="heart" />
            <FavCount tenant={tenant} />
          </a>
          {meta.phone ? (
            <a className="hw-phone" href={`tel:${meta.phone.replace(/[^+\d]/g, '')}`}>
              <Ico name="phone" /> {meta.phone}
            </a>
          ) : null}
        </div>
      </div>
    </header>
  );
}

function Footer({ meta, tenant, city, logo }: { meta: SiteMeta; tenant: string; city: string; logo: string }) {
  const home = `/vitrine/${tenant}`;
  const props = `${home}?view=properties`;
  return (
    <>
      <section className="hw-cta">
        <div className="hw-wrap hw-cta-inner">
          <div>
            <span className="hw-eyebrow">{tr('FAISONS CONNAISSANCE')}</span>
            <h2>
              {tr('Et si votre prochaine adresse')}
              <br />
              {tr('commençait ici ?')}
            </h2>
          </div>
          <a className="hw-btn gold" href={meta.contact ? `${home}?view=contact` : props} data-contact-trigger={meta.contact ? '' : undefined}>
            {meta.contact ? tr('Contactez-moi') : tr('Découvrir les biens')} <span aria-hidden="true">↗</span>
          </a>
        </div>
      </section>
      <footer className="hw-footer hw-wrap">
        <div className="hw-footer-grid">
          <div>
            <Brand home={home} title={meta.title} logo={logo} />
            <p>{tr(meta.bio) || tr('Un accompagnement immobilier à votre mesure.')}</p>
          </div>
          <div>
            <h4>{tr('Explorer')}</h4>
            <a href={props}>{tr('Les propriétés')}</a>
            <a href={`${home}?view=services`}>{tr('Nos services')}</a>
            <a href={`${home}?view=about`}>{tr('Votre agent')}</a>
          </div>
          <div>
            <h4>{tr('Informations')}</h4>
            {meta.contact ? <a href={`${home}?view=contact`} data-contact-trigger>{tr('Contact')}</a> : null}
            <a href={`${home}?view=faq`}>{tr('Questions fréquentes')}</a>
            <a href={`${home}?view=favorites`}>{tr('Mes favoris')}</a>
          </div>
          <div>
            <h4>{tr('Restons en contact')}</h4>
            {meta.phone ? <a href={`tel:${meta.phone.replace(/[^+\d]/g, '')}`}>{meta.phone}</a> : null}
            {meta.email ? <a href={`mailto:${meta.email}`}>{meta.email}</a> : null}
            {city ? <p>{city}</p> : null}
          </div>
        </div>
        <div className="hw-footer-bottom">
          <span>
            © {new Date().getFullYear()} {meta.title}
          </span>
          <span>{tr('Propulsé par Haven')}</span>
        </div>
      </footer>
    </>
  );
}

// ---------------------------------------------------------------------------
// Home / page sections
// ---------------------------------------------------------------------------
function ServicesGrid() {
  return (
    <div className="hw-services-grid">
      {SERVICES.map(([ic, n, d], i) => (
        <article className="hw-service" key={n}>
          <div className="hw-service-top">
            <span>0{i + 1}</span>
            <Ico name={ic} />
          </div>
          <h3>{tr(n)}</h3>
          <p>{tr(d)}</p>
        </article>
      ))}
    </div>
  );
}

function AboutBlock({ meta, title, heroCity, home, agentPhotoUrl }: { meta: SiteMeta; title: string; heroCity: string; home: string; agentPhotoUrl: string }) {
  return (
    <section className="hw-section hw-wrap hw-about" id="about">
      <div>
        <span className="hw-eyebrow">{tr('VOTRE PARTENAIRE IMMOBILIER')}</span>
        <h2>{tr('Un accompagnement à la hauteur de votre projet.')}</h2>
        <p>{tr(meta.bio) || tr('Je vous accompagne à chaque étape de votre projet immobilier, avec attention et transparence.')}</p>
        <div className="hw-actions">
          <a className="hw-btn outline" href={`${home}?view=properties`}>
            {tr('Voir les biens')} <span aria-hidden="true">↗</span>
          </a>
          {meta.contact ? (
            <a className="hw-btn gold" href={`${home}?view=contact`} data-contact-trigger>
              {tr('Me contacter')} <span aria-hidden="true">↗</span>
            </a>
          ) : null}
        </div>
        <div className="hw-agent-signature">
          <strong>{title}</strong>
          <span>{tr('Agent immobilier')}{heroCity ? ` · ${heroCity}` : ''}</span>
        </div>
      </div>
      <div className="hw-agent-frame">
        {agentPhotoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="hw-agent-photo" src={agentPhotoUrl} alt={title} />
        ) : (
          <div className="hw-agent-placeholder" aria-label={tr('Photo de l’agent non fournie')}>
            <span>{tr('Photo de l’agent à personnaliser')}</span>
          </div>
        )}
      </div>
    </section>
  );
}

function Milestones({ total, cityCount }: { total: number; cityCount: number }) {
  const items: [string, string | number, string][] = [
    ['home', total, tr('Biens disponibles')],
    ['pin', cityCount, tr('Secteurs couverts')],
    ['shield', '100%', tr('Accompagnement personnalisé')],
    ['heart', '01', tr('Interlocuteur dédié')],
  ];
  return (
    <div className="hw-milestones">
      <div className="hw-wrap hw-milestone-grid">
        {items.map(([ic, v, n]) => (
          <div key={n}>
            <Ico name={ic} />
            <strong>{v}</strong>
            <span>{n}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Featured({
  featured,
  thumbs,
  tenant,
  contact,
  home,
}: {
  featured: Property[];
  thumbs: Map<string, string>;
  tenant: string;
  contact: boolean;
  home: string;
}) {
  return (
    <section className="hw-section hw-wrap">
      <SectionHead
        eyebrow={tr('SÉLECTION IMMOBILIÈRE')}
        title={tr('Propriétés en vedette')}
        desc={tr('Découvrez les biens sélectionnés et publiés par votre agent.')}
      />
      {featured.length ? (
        <div className="hw-featured">
          <div>
            <PropertyCard p={featured[0]} tenant={tenant} thumb={thumbs.get(featured[0].id)} contact={contact} />
          </div>
          <div className="hw-featured-side">
            {featured.slice(1).map((p) => (
              <PropertyCard key={p.id} p={p} tenant={tenant} thumb={thumbs.get(p.id)} contact={contact} />
            ))}
          </div>
        </div>
      ) : (
        <div className="hw-empty">
          <div className="hw-empty-icon">
            <Ico name="home" />
          </div>
          <h3>{tr('Aucune annonce disponible pour le moment.')}</h3>
          <p>{tr('Les annonces apparaissent ici dès que l’agent les publie dans Haven CRM.')}</p>
        </div>
      )}
      <div className="hw-center">
        <a className="hw-btn outline" href={`${home}?view=properties`}>
          {tr('Toutes les propriétés')} <span aria-hidden="true">↗</span>
        </a>
      </div>
    </section>
  );
}

const areaCount = (n: number) => `${n}${siteLang() === 'en' && n === 1 ? ' property · Explore ↗' : tr(' biens · Explorer ↗')}`;

function Neighborhoods({
  cities,
  allProps,
  home,
  images,
}: {
  cities: string[];
  allProps: Property[];
  home: string;
  images?: Map<string, string>;
}) {
  if (!cities.length) return null;
  return (
    <section className="hw-section hw-wrap">
      <SectionHead
        eyebrow={tr('TROUVEZ VOTRE QUARTIER')}
        title={tr('Des lieux où il fait bon vivre')}
        desc={tr('Explorez les secteurs couverts par votre agent immobilier.')}
      />
      <div className="hw-neighborhood-grid">
        {cities.slice(0, 5).map((c) => {
          const img = images?.get(c);
          return (
            <a className="hw-neighborhood" key={c} href={`${home}?view=properties&q=${encodeURIComponent(c)}`}>
              {img ? (
                <div className="hw-editorial">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img} alt={c} />
                </div>
              ) : (
                <Editorial />
              )}
              <div>
                <h3>{c}</h3>
                <span>{areaCount(allProps.filter((p) => p.city === c).length)}</span>
              </div>
            </a>
          );
        })}
      </div>
    </section>
  );
}

function Work() {
  return (
    <section className="hw-section hw-cream">
      <div className="hw-wrap">
        <SectionHead
          eyebrow={tr('UN PARCOURS SIMPLE')}
          title={tr('Comment ça marche ?')}
          desc={tr('Un premier échange, des solutions concrètes et un accompagnement jusqu’à la signature.')}
        />
        <div className="hw-work-grid">
          {[
            ['calendar', tr('Premier rendez-vous')],
            ['search', tr('Trouver le bon bien')],
            ['check', tr('Concrétiser votre projet')],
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
  );
}

function Reviews() {
  return (
    <section className="hw-section hw-sand">
      <div className="hw-wrap">
        <SectionHead eyebrow={tr('NOS ENGAGEMENTS')} title={tr('Une relation qui fait la différence')} />
        <div className="hw-review-grid">
          {REVIEWS.map(([n, d]) => (
            <article key={n}>
              <span className="hw-stars" aria-hidden="true">
                ★★★★★
              </span>
              <h3>{tr(n)}</h3>
              <p>{tr(d)}</p>
              <small>{tr('Engagement de service')}</small>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Blog({ home }: { home: string }) {
  return (
    <section className="hw-section hw-wrap">
      <SectionHead eyebrow={tr('CONSEILS IMMOBILIERS')} title={tr('Le journal immobilier')} />
      <div className="hw-blog-grid">
        {ARTICLES.map((a, i) => (
          <article key={a.t}>
            <Editorial />
            <div>
              <span className="hw-eyebrow">{tr(a.k)}</span>
              <h3>
                <a href={`${home}?view=article&post=${i}`} data-article-trigger={i}>{tr(a.t)}</a>
              </h3>
              <p>{tr(a.body[0])}</p>
              <a className="hw-text-link" href={`${home}?view=article&post=${i}`} data-article-trigger={i}>
                {tr('Lire l’article')} <Ico name="arrow" />
              </a>
            </div>
          </article>
        ))}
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
        <span className="hw-eyebrow">{tr('UN PREMIER ÉCHANGE')}</span>
        <h2>{tr('Comment puis-je vous aider ?')}</h2>
        {meta.bio ? <p>{tr(meta.bio)}</p> : <p>{tr('Votre agent est à votre écoute pour votre projet immobilier.')}</p>}
        {meta.phone ? (
          <p>
            <Ico name="phone" /> <a href={`tel:${meta.phone.replace(/[^+\d]/g, '')}`}>{meta.phone}</a>
          </p>
        ) : null}
        {meta.email ? (
          <p>
            <Ico name="mail" /> <a href={`mailto:${meta.email}`}>{meta.email}</a>
          </p>
        ) : null}
      </div>
      <div className="hw-detail-box">
        <h3>{tr('Envoyer une demande')}</h3>
        {sentOk ? (
          <p className="hw-notice">{tr('Merci, votre message a bien été envoyé. L’agence vous recontactera rapidement.')}</p>
        ) : null}
        {errCode === 'champs' ? <p className="hw-notice">{tr('Merci d’indiquer votre nom, un email valide et un message.')}</p> : null}
        {errCode === '1' ? <p className="hw-notice">{tr('Une erreur est survenue. Réessayez.')}</p> : null}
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
          <input name="name" placeholder={tr('Votre nom')} required className="hw-field" />
          <input name="email" type="email" placeholder={tr('Votre email')} required className="hw-field" />
          <input name="phone" placeholder={tr('Votre téléphone (facultatif)')} className="hw-field" />
          <select name="kind" defaultValue={preselect ? 'Visite' : 'Contact'} className="hw-field">
            {kinds.map((k) => (
              <option key={k} value={k}>
                {tr(k)}
              </option>
            ))}
          </select>
          {properties.length > 0 ? (
            <select name="property" defaultValue={preselect} className="hw-field">
              <option value="">{tr('Demande générale (aucun bien précis)')}</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.address} — {p.city}
                </option>
              ))}
            </select>
          ) : null}
          <textarea name="message" placeholder={tr('Votre message')} required rows={4} maxLength={2000} className="hw-field" />
          <button type="submit" className="hw-btn gold">
            {tr('Envoyer ma demande')} <span aria-hidden="true">↗</span>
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
  const view = one(sp.view) || 'home';
  const sent = one(sp.sent);
  const errCode = one(sp.error);
  const bien = one(sp.bien);
  const lang = await initLang(typeof sp.studio === 'string');

  const supabase = await createClient();
  const admin = createAdminClient();
  const { data: access } = await admin.from('sites').select('suspended').eq('tenant_id', tenant).maybeSingle();
  if (access?.suspended) {
    return <main style={{ maxWidth: 640, margin: '10vh auto', padding: 24, textAlign: 'center' }}><h1>{tr('Site temporairement indisponible')}</h1><p>{tr('Merci de revenir ultérieurement.')}</p></main>;
  }

  // A tenant has one site type online; only then does the micropage take over.
  const micropage = await loadMicropage(tenant, sp);
  if (micropage) return <MicropageView page={micropage} sp={sp} />;

  const { data: name } = await supabase.rpc('haven_public_tenant', { target: tenant });
  if (!name) notFound();
  const tenantName = name as string;

  const { data: metaData } = await supabase.rpc('haven_public_site_meta', { target: tenant });
  const meta = (metaData ?? null) as SiteMeta | null;

  if (!meta) {
    return (
      <main style={{ maxWidth: 640, margin: '0 auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
        <h1 style={{ marginBottom: 8 }}>{tenantName}</h1>
        <p style={{ color: '#666' }}>{tr('Ce site est actuellement désactivé. Revenez bientôt.')}</p>
      </main>
    );
  }

  let layout = LAYOUTS.has(meta.layout) ? meta.layout : 'prestige';
  const { data: siteVersion } = await admin.from('sites').select('template_id,template_version,published').eq('tenant_id', tenant).maybeSingle();
  const { data: tenantColors } = await admin.from('tenants').select('website').eq('id', tenant).maybeSingle();
  const palette = (tenantColors?.website ?? {}) as { primary?: string; secondary?: string; accent?: string };
  const publishedStudio = siteVersion?.published as { tagline?: string; navigation?: { view: string; label: string; href?: string; children?: { view: string; label: string; href?: string }[] }[]; content?: Record<string, string> } | null;
  let previewModel = '';
  let previewVersion = 0;
  if (typeof sp.studio === 'string' && typeof sp.model === 'string' && /^[-a-z0-9_]{1,80}$/i.test(sp.model) && typeof sp.version === 'string' && /^\d{1,5}$/.test(sp.version)) {
    const { data: auth } = await supabase.auth.getUser();
    if (auth.user) {
      const { data: membership } = await supabase.from('tenant_members').select('tenant_id').eq('tenant_id', tenant).eq('user_id', auth.user.id).maybeSingle();
      if (membership) { previewModel = sp.model; previewVersion = Number(sp.version); }
    }
  }
  const templateId = previewModel || siteVersion?.template_id || layout;
  const versionQuery = admin.from('template_versions').select('design,renderer').eq('template_id', templateId);
  const { data: templateVersion } = previewVersion
    ? await versionQuery.eq('version', previewVersion).eq('status', 'published').maybeSingle()
    : siteVersion?.template_version
    ? await versionQuery.eq('version', siteVersion.template_version).maybeSingle()
    : await versionQuery.eq('status', 'published').order('version', { ascending: false }).limit(1).maybeSingle();
  if (previewVersion && templateVersion?.renderer && LAYOUTS.has(templateVersion.renderer)) layout = templateVersion.renderer;
  const design = templateVersion?.design as import('../../../lib/templates/package').TemplateDesign | undefined;
  const pageCopy = design?.pages?.[view];
  const hex = (v: string) => /^#[0-9a-f]{6}$/i.test(v);
  const accent = hex(meta.accent) && meta.accent.toLowerCase() !== '#3568e8' ? meta.accent : '';
  const styleVars: Record<string, string> = {};
  if (design && hex(design.accent)) styleVars['--hw-gold'] = design.accent;
  if (design && hex(design.background)) styleVars['--haven-background'] = design.background;
  if (design && hex(design.foreground)) styleVars['--haven-foreground'] = design.foreground;
  if (design && hex(design.surface)) styleVars['--hw-cream'] = design.surface;
  if (design?.font) styleVars['--haven-font'] = design.font;
  if (design?.radius !== undefined) styleVars['--haven-radius'] = `${design.radius}px`;
  if (accent) styleVars['--hw-gold'] = accent;
  if (hex(palette.primary ?? '')) styleVars['--haven-primary'] = palette.primary!;
  if (hex(palette.secondary ?? '')) styleVars['--haven-secondary'] = palette.secondary!;
  if (hex(palette.primary ?? '')) styleVars['--haven-primary-contrast'] = paletteText(palette.primary!);
  if (hex(palette.accent ?? '')) styleVars['--haven-accent-contrast'] = paletteText(palette.accent!);
  if (hex(meta.background)) styleVars['--haven-background'] = meta.background;
  if (hex(meta.foreground)) styleVars['--haven-foreground'] = meta.foreground;
  if (meta.font) styleVars['--haven-font'] = meta.font;
  const appStyle = styleVars as React.CSSProperties;
  const title = meta.title.trim() || tenantName;
  const home = `/vitrine/${tenant}`;

  const { data: listData } = await supabase.rpc('haven_public_listings', { target: tenant });
  const { data: place } = await supabase.rpc('haven_public_locale', { target: tenant });
  const agentLocale = localeFrom((place as { currency?: string } | null)?.currency, (place as { country?: string } | null)?.country);
  const allProps = ((listData ?? []) as Omit<Property, 'locale'>[]).map((p): Property => ({ ...p, locale: agentLocale }));
  // HAVEN Property Search and MLS notices: nothing changes while these modules are off.
  const site = await siteSearch(admin, tenant, await visitorKey());
  setNotices(await noticesFor(admin, tenant, allProps.map((p) => p.id)));
  const marketNotices: Notice[] = [];
  const cities = [...new Set(allProps.map((p) => p.city).filter(Boolean))];
  // The agent's own city (from their profile) is the storefront's primary area;
  // fall back to the first listing city only when the profile has none.
  const heroCity = meta.city?.trim() || cities[0] || '';
  const preselect = allProps.find((p) => p.id === bien)?.id ?? '';

  const sign = async (p: string) => {
    if (!p) return '';
    try { const url = new URL(p); if (url.protocol === 'https:' && !url.username && !url.password) return url.href; } catch { /* Storage path. */ }
    return (await admin.storage.from(BUCKET).createSignedUrl(p, 3600)).data?.signedUrl ?? '';
  };
  const [logoUrl, agentPhotoUrl, uploadedHeroImageUrl, uploadedHeroVideoUrl] = await Promise.all([sign(meta.logo), sign(meta.agentPhoto), sign(meta.heroImage), sign(meta.heroVideo)]);
  const { image: heroImageUrl, video: heroVideoUrl } = resolveHeroMedia(
    { heroImage: uploadedHeroImageUrl, heroVideo: uploadedHeroVideoUrl }, design,
  );
  let body: React.ReactNode;

  if (view === 'detail' && one(sp.mls)) {
    let listing = null;
    if (site.idx) try { listing = await getMarketListing(admin, site.idx, one(sp.mls).slice(0, 100)); } catch (error) { if (!(error instanceof MlsError)) throw error; }
    if (listing && site.idx && (listing.status === 'Actif' || listing.status === 'Sous contrat')) {
      const place = listing.address ?? tr('Adresse non communiquée');
      marketNotices.push(marketNotice(listing, site.idx.config));
      body = (
        <>
          <Banner eyebrow={tr('DÉTAIL DE LA PROPRIÉTÉ')} title={place} desc={listing.city} home={home} />
          <MarketDetail l={listing} tenant={tenant} currency={agentLocale.currency} config={site.idx.config} visits={meta.visits} contact={meta.contact} status={one(sp.demande)}
            gallery={listing.photos.length ? <Gallery photos={listing.photos.map((photo) => photo.url)} alt={place} lang={siteLang()} /> : <div className="hw-gallery"><div className="hw-gallery-main"><Editorial /></div></div>} />
        </>
      );
    } else {
      body = (
        <>
          <Banner eyebrow={tr('ANNONCE')} title={tr('Ce bien n’est pas disponible')} desc={tr('Il est peut-être vendu ou n’est plus publié.')} home={home} />
          <div className="hw-section hw-wrap"><a className="hw-btn gold" href={`${home}?view=properties`}>{tr('Retour aux propriétés')}</a></div>
        </>
      );
    }
  } else if (view === 'detail') {
    const id = one(sp.id);
    const p = allProps.find((x) => x.id === id);
    if (!p) {
      body = (
        <>
          <Banner eyebrow={tr('ANNONCE')} title={tr('Ce bien n’est pas disponible')} desc={tr('Il est peut-être vendu ou n’est plus publié.')} home={home} />
          <div className="hw-section hw-wrap">
            <a className="hw-btn gold" href={`${home}?view=properties`}>
              {tr('Retour aux propriétés')} <span aria-hidden="true">↗</span>
            </a>
          </div>
        </>
      );
    } else {
      const photos = await listPhotos(admin, tenant, p.id);
      body = (
        <>
          <Banner eyebrow={tr('DÉTAIL DE LA PROPRIÉTÉ')} title={p.address} desc={p.city} home={home} />
          <section className="hw-section hw-wrap hw-detail">
            <div>
              {photos.length ? (
                <Gallery photos={photos} alt={p.address} lang={siteLang()} />
              ) : (
                <div className="hw-gallery">
                  <div className="hw-gallery-main">
                    <Editorial />
                  </div>
                </div>
              )}
              <div className="hw-detail-description">
                <span className="hw-eyebrow">{tr('À PROPOS DE CE BIEN')}</span>
                <h2>{tr('Découvrez la propriété')}</h2>
                <p>{p.description || tr('Description détaillée disponible sur demande auprès de votre agent.')}</p>
                <Specs p={p} big />
                <h3>{tr('Localisation')}</h3>
                <p>
                  {p.address}, {p.city}
                </p>
                <ListedBy id={p.id} full />
              </div>
            </div>
            <aside className="hw-detail-side">
              <div className="hw-detail-box">
                <span className="hw-eyebrow">{p.transaction === 'Location' ? tr('À LOUER') : tr('À VENDRE')}</span>
                <h2>{priceLabel(p)}</h2>
                <p>{p.address}</p>
                <div className="hw-detail-buttons">
                  {meta.visits ? (
                    <a className="hw-btn gold" href={`${home}?view=contact&bien=${encodeURIComponent(p.id)}`} data-contact-trigger data-contact-property={p.id}>
                      {tr('Demander une visite')} <span aria-hidden="true">↗</span>
                    </a>
                  ) : null}
                  {meta.contact ? (
                    <a className="hw-btn outline" href={`${home}?view=contact&bien=${encodeURIComponent(p.id)}`} data-contact-trigger data-contact-property={p.id}>
                      {tr('Contacter mon agent')} <span aria-hidden="true">↗</span>
                    </a>
                  ) : null}
                  <FavoriteButton tenant={tenant} id={p.id} variant="detail" lang={siteLang()} />
                </div>
              </div>
              <div className="hw-detail-box">
                <span className="hw-eyebrow">{tr('VOTRE AGENT')}</span>
                <div className="hw-detail-agent">
                  {agentPhotoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img data-agent-photo className="hw-agent-photo" src={agentPhotoUrl} alt={title} />
                  ) : <span className="hw-initials">{initials(title)}</span>}
                  <div>
                    <h3>{title}</h3>
                    <p>{heroCity || tr('Agent immobilier')}</p>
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
  } else if (view === 'properties' && site.search) {
    const { data: searchable } = await supabase.rpc('haven_public_search_listings', { target: tenant });
    const criteria = readCriteria(legacyQuery(sp));
    const number = Math.max(1, Math.min(1000, Number.parseInt(one(sp.page), 10) || 1));
    const results = await searchPublic(admin, site.idx, (searchable ?? []) as MicropageListing[], criteria, { locale: agentLocale, lang: siteLang(), page: number, size: 12, only: site.only });
    const thumbs = await listThumbs(admin, tenant, results.own.map((p) => p.id));
    if (site.idx) for (const listing of results.market) marketNotices.push(marketNotice(listing, site.idx.config));
    body = (
      <>
        <Banner eyebrow={tr('NOTRE CATALOGUE')} title={tr('Trouvez votre prochain bien')} desc={tr('Des propriétés sélectionnées pour vous.')} home={home} />
        <SearchView home={home} tenant={tenant} criteria={criteria} results={results} number={number} size={12} list={one(sp.layout) === 'list'} locale={agentLocale} site={site} alert={one(sp.alerte)} thumbs={thumbs}
          card={(item) => { const p = allProps.find((x) => x.id === item.id); return p ? <PropertyCard key={p.id} p={p} tenant={tenant} thumb={thumbs.get(p.id)} contact={meta.contact} /> : null; }} />
      </>
    );
  } else if (view === 'properties' || view === 'featured') {
    const isFeatured = view === 'featured';
    const q = one(sp.q).trim().toLowerCase();
    const fTransaction = one(sp.transaction);
    const fType = one(sp.type);
    const fBeds = Number(one(sp.beds)) || 0;
    const fMax = Number(one(sp.max)) || 0;
    const sort = one(sp.sort) || 'recent';
    const display = one(sp.layout) === 'list' ? 'list' : 'grid';
    const shown = Math.max(9, Number(one(sp.shown)) || 9);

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
    if (isFeatured) list = list.slice(0, 4);

    const visible = isFeatured ? list : list.slice(0, shown);
    const thumbs = await listThumbs(admin, tenant, visible.map((p) => p.id));

    const qstr = (over: Record<string, string | number>) => {
      const merged: Record<string, string | number> = {
        view: 'properties',
        q: one(sp.q),
        transaction: fTransaction,
        type: fType,
        max: one(sp.max),
        beds: one(sp.beds),
        sort: sort === 'recent' ? '' : sort,
        layout: display === 'list' ? 'list' : '',
        ...over,
      };
      const usp = new URLSearchParams();
      for (const [k, v] of Object.entries(merged)) if (v) usp.set(k, String(v));
      return `${home}?${usp.toString()}`;
    };

    body = (
      <>
        <Banner
          eyebrow={tr('NOTRE CATALOGUE')}
          title={isFeatured ? tr('Biens en vedette') : tr('Trouvez votre prochain bien')}
          desc={tr('Des propriétés sélectionnées pour vous.')}
          home={home}
        />
        <section className="hw-wrap hw-section hw-listing">
          {!isFeatured ? (
            <form className="hw-filter" method="get">
              <input type="hidden" name="view" value="properties" />
              <input type="hidden" name="layout" value={display === 'list' ? 'list' : ''} />
              <label>
                {tr('Ville ou adresse')}
                <input name="q" defaultValue={one(sp.q)} placeholder={tr('Ville, adresse…')} />
              </label>
              <label>
                {tr('Transaction')}
                <select name="transaction" defaultValue={fTransaction}>
                  <option value="">{tr('Toutes')}</option>
                  <option value="Vente">{tr('Vente')}</option>
                  <option value="Location">{tr('Location')}</option>
                </select>
              </label>
              <label>
                {tr('Type')}
                <select name="type" defaultValue={fType}>
                  <option value="">{tr('Tous')}</option>
                  <option value="Maison">{tr('Maison')}</option>
                  <option value="Condo">{tr('Condo')}</option>
                  <option value="Townhouse">{tr('Townhouse')}</option>
                  <option value="Appartement">{tr('Appartement')}</option>
                  {['Villa', 'Terrain'].filter((type) => allProps.some((p) => p.type === type)).map((type) => <option key={type} value={type}>{tr(type)}</option>)}
                </select>
              </label>
              <label>
                {tr('Prix max ({currency})', { currency: currencySymbol(agentLocale.currency) })}
                <input type="number" min="0" name="max" defaultValue={one(sp.max)} placeholder={tr('Sans limite')} />
              </label>
              <label>
                {tr('Trier')}
                <select name="sort" defaultValue={sort}>
                  <option value="recent">{tr('Plus récents')}</option>
                  <option value="low">{tr('Prix croissant')}</option>
                  <option value="high">{tr('Prix décroissant')}</option>
                </select>
              </label>
              <button className="hw-btn gold" type="submit">
                <Ico name="search" /> {tr('Rechercher')}
              </button>
            </form>
          ) : null}
          <div className="hw-list-toolbar">
            <span>{list.length}{siteLang() === 'en' && list.length === 1 ? ' property found' : tr(' bien(s) trouvé(s)')}</span>
            {!isFeatured ? (
              <div>
                <a className="hw-view-btn" aria-pressed={display === 'grid'} href={qstr({ layout: '' })}>
                  {tr('Grille')}
                </a>
                <a className="hw-view-btn" aria-pressed={display === 'list'} href={qstr({ layout: 'list' })}>
                  {tr('Liste')}
                </a>
              </div>
            ) : null}
          </div>
          <div className={`hw-results ${display}`}>
            {visible.length === 0 ? (
              <div className="hw-empty">
                <div className="hw-empty-icon">
                  <Ico name="home" />
                </div>
                <h3>{tr('Aucun bien correspondant.')}</h3>
                <p>{tr('Modifiez les filtres ou découvrez toutes les propriétés.')}</p>
                <a className="hw-btn outline" href={`${home}?view=properties`}>
                  {tr('Toutes les propriétés')} <span aria-hidden="true">↗</span>
                </a>
              </div>
            ) : (
              visible.map((p) => (
                <PropertyCard key={p.id} p={p} tenant={tenant} thumb={thumbs.get(p.id)} contact={meta.contact} />
              ))
            )}
          </div>
          {!isFeatured && list.length > shown ? (
            <div className="hw-center hw-more">
              <a className="hw-btn outline" href={qstr({ shown: shown + 9 })}>
                {tr('Afficher davantage')} <span aria-hidden="true">↗</span>
              </a>
            </div>
          ) : null}
        </section>
      </>
    );
  } else if (view === 'favorites') {
    const thumbs = await listThumbs(admin, tenant, allProps.map((p) => p.id));
    body = (
      <>
        <Banner eyebrow={tr('VOTRE SÉLECTION')} title={tr('Mes favoris')} desc={tr('Les biens que vous avez enregistrés sur ce navigateur.')} home={home} />
        <section className="hw-wrap hw-section hw-listing">
          <FavoritesGrid tenant={tenant} lang={siteLang()}>
            {allProps.map((p) => (
              <PropertyCard key={p.id} p={p} tenant={tenant} thumb={thumbs.get(p.id)} contact={meta.contact} />
            ))}
          </FavoritesGrid>
        </section>
      </>
    );
  } else if (view === 'services') {
    body = (
      <>
        <Banner eyebrow={tr('SERVICES')} title={tr('Un accompagnement à chaque étape')} desc={tr('Acheter, vendre, louer ou préparer votre financement.')} home={home} />
        <section className="hw-section hw-wrap">
          <div className="hw-service-detail">
            {SERVICES.map(([ic, n, d], index) => (
              <article key={n}>
                <div className="hw-service-detail-top">
                  <span className="hw-service-detail-number">0{index + 1}</span>
                  <span className="hw-service-detail-icon"><Ico name={ic} /></span>
                </div>
                <div className="hw-service-detail-copy">
                  <h2>{tr(n)}</h2>
                  <p>{tr(d)}</p>
                </div>
                {meta.contact ? (
                  <a className="hw-service-detail-link" href={`${home}?view=contact`} data-contact-trigger>
                    {tr('Parlons-en')} <span aria-hidden="true">↗</span>
                  </a>
                ) : (
                  <a className="hw-service-detail-link" href={`${home}?view=properties`}>
                    {tr('Voir les annonces')} <span aria-hidden="true">↗</span>
                  </a>
                )}
              </article>
            ))}
          </div>
        </section>
        <Work />
      </>
    );
  } else if (view === 'about') {
    body = (
      <>
        <Banner eyebrow={tr('À PROPOS')} title={tr('Rencontrez votre agent')} desc={tr('Un partenaire de confiance pour votre projet immobilier.')} home={home} />
        <AboutBlock meta={meta} title={title} heroCity={heroCity} home={home} agentPhotoUrl={agentPhotoUrl} />
        <Milestones total={allProps.length} cityCount={cities.length} />
        <Work />
      </>
    );
  } else if (view === 'neighborhoods') {
    const areaImages = await cityThumbs(admin, tenant, cities.slice(0, 5), allProps);
    body = (
      <>
        <Banner eyebrow={tr('QUARTIERS')} title={tr('Explorez nos secteurs')} home={home} />
        <Neighborhoods cities={cities} allProps={allProps} home={home} images={areaImages} />
      </>
    );
  } else if (view === 'testimonials') {
    body = (
      <>
        <Banner eyebrow={tr('TÉMOIGNAGES')} title={tr('La confiance au cœur de nos échanges')} home={home} />
        <Reviews />
      </>
    );
  } else if (view === 'blog') {
    body = (
      <>
        <Banner eyebrow={tr('BLOG')} title={tr('Le journal immobilier')} desc={tr('Conseils et idées pour votre projet.')} home={home} />
        <Blog home={home} />
      </>
    );
  } else if (view === 'article') {
    const idx = Number(one(sp.post));
    const a = ARTICLES[idx];
    body = a ? (
      <>
        <Banner eyebrow={tr(a.k)} title={tr(a.t)} desc={tr('Le journal immobilier')} home={home} />
        <article className="hw-wrap hw-section hw-article">
          <Editorial />
          {a.body.map((para, j) => (
            <div key={j}>
              <h2>{[tr('Préparer votre projet'), tr('Comparer vos options'), tr('Passer à l’action')][j] ?? tr('En pratique')}</h2>
              <p>{tr(para)}</p>
            </div>
          ))}
          <a className="hw-btn outline" href={`${home}?view=blog`}>
            {tr('Retour au journal')} <span aria-hidden="true">↗</span>
          </a>
        </article>
      </>
    ) : (
      <>
        <Banner eyebrow={tr('BLOG')} title={tr('Article introuvable')} home={home} />
        <section className="hw-wrap hw-section">
          <a className="hw-btn gold" href={`${home}?view=blog`}>
            {tr('Retour au journal')} <span aria-hidden="true">↗</span>
          </a>
        </section>
      </>
    );
  } else if (view === 'projects') {
    const featured = allProps.slice(0, 4);
    const thumbs = await listThumbs(admin, tenant, featured.map((p) => p.id));
    body = (
      <>
        <Banner eyebrow={tr('PROJETS')} title={tr('Des projets de vie')} desc={tr('Découvrez les biens en cours de commercialisation.')} home={home} />
        <Featured featured={featured} thumbs={thumbs} tenant={tenant} contact={meta.contact} home={home} />
      </>
    );
  } else if (view === 'privacy') {
    body = (
      <>
        <Banner eyebrow={tr('CONFIDENTIALITÉ')} title={tr('Vos données')} desc={tr('Les informations transmises via ce site servent uniquement à traiter votre demande.')} home={home} />
        <article className="hw-wrap hw-section hw-article">
          <p>{tr('Vos coordonnées sont utilisées par l’agent pour répondre à votre demande immobilière. Elles ne sont pas publiées sur le site. Pour toute question relative à vos données, utilisez le formulaire de contact.')}</p>
          {meta.contact ? <a className="hw-btn gold" href={`${home}?view=contact`} data-contact-trigger>{tr('Nous contacter')} <span aria-hidden="true">↗</span></a> : null}
        </article>
      </>
    );
  } else if (view === 'faq') {
    body = (
      <>
        <Banner eyebrow={tr('QUESTIONS FRÉQUENTES')} title={tr('Toutes vos questions')} desc={tr('Les réponses aux questions les plus courantes.')} home={home} />
        <section className="hw-section hw-wrap hw-faq">
          {FAQ.map(([q, a]) => (
            <details key={q}>
              <summary>
                {tr(q)}
                <span>+</span>
              </summary>
              <p>{tr(a)}</p>
            </details>
          ))}
        </section>
      </>
    );
  } else if (view === 'contact') {
    body = (
      <>
        <Banner eyebrow={tr('CONTACT')} title={tr('Parlons de votre projet')} desc={tr('Votre agent est à votre écoute.')} home={home} />
        {meta.contact ? (
          <ContactSection
            meta={meta}
            tenant={tenant}
            properties={allProps}
            preselect={preselect}
            sentOk={sent === '1'}
            errCode={errCode}
          />
        ) : (
          <section className="hw-section hw-wrap">
            <p>{tr('Les formulaires de contact sont actuellement désactivés par l’agent.')}</p>
          </section>
        )}
      </>
    );
  } else {
    // ---- Home --------------------------------------------------------------
    const featured = allProps.slice(0, 4);
    const thumbs = await listThumbs(admin, tenant, featured.map((p) => p.id));
    const areaImages = await cityThumbs(admin, tenant, cities.slice(0, 5), allProps);
    const copy = HERO_COPY[layout];
    const customTagline = meta.tagline && (meta.tagline !== PLACEHOLDER_TAGLINE || publishedStudio?.tagline === meta.tagline);
    const heroH1 = customTagline ? meta.tagline : copy ? copy[0] : DEFAULT_H1;
    const defaultSubtitle = copy ? copy[1] : DEFAULT_SUB;
    const heroSub = typeof sp.studio === 'string' ? defaultSubtitle : publishedStudio?.content?.['home:hero:subtitle'] ?? defaultSubtitle;

    const SECTION_RENDER: Record<string, React.ReactNode> = {
      about: <AboutBlock meta={meta} title={title} heroCity={heroCity} home={home} agentPhotoUrl={agentPhotoUrl} />,
      figures: <Milestones total={allProps.length} cityCount={cities.length} />,
      listings: <Featured featured={featured} thumbs={thumbs} tenant={tenant} contact={meta.contact} home={home} />,
      areas: <Neighborhoods cities={cities} allProps={allProps} home={home} images={areaImages} />,
      process: <Work />,
      reviews: <Reviews />,
      journal: <Blog home={home} />,
    };
    const DEFAULT_ORDER = ['about', 'figures', 'listings', 'areas', 'process', 'reviews', 'journal'];
    const sectionOrder = (meta.sections && meta.sections.length ? meta.sections : DEFAULT_ORDER).filter(
      (k) => k in SECTION_RENDER,
    );

    body = (
      <>
        <section className="hw-hero">
          {heroVideoUrl ? (
            <video autoPlay muted loop playsInline poster={heroImageUrl || '/assets/website/hero-poster.png'}>
              <source src={heroVideoUrl} />
            </video>
          ) : heroImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="haven-hero-image" src={heroImageUrl} alt="" />
          ) : (
            <video autoPlay muted loop playsInline poster="/assets/website/hero-poster.png" preload="metadata">
              <source src="/assets/website/hero.mp4" type="video/mp4" />
            </video>
          )}
          <div className="hw-hero-shade" />
          <div className="hw-hero-content">
            <span className="hw-hero-agent">
              {title} {heroCity ? <i /> : null} {heroCity}
            </span>
            <h1>{tr(heroH1)}</h1>
            <p>{tr(heroSub)}</p>
            <div className="hw-actions hw-hero-actions">
              {meta.contact ? (
                <a className="hw-btn gold" href={`${home}?view=contact`} data-contact-trigger>
                  {tr('Contactez-moi')} <span aria-hidden="true">↗</span>
                </a>
              ) : null}
              <a className="hw-btn white-outline" href={`${home}?view=properties`}>
                {tr('Voir les propriétés')} <span aria-hidden="true">↗</span>
              </a>
            </div>
            {site.search ? <SearchForm home={home} criteria={readCriteria({})} currency={agentLocale.currency} hero /> : layout === 'modern' ? (
              <form className="haven-hero-search" method="get" action={home}>
                <input type="hidden" name="view" value="properties" />
                <input name="q" placeholder={tr('Ville, adresse ou mot-clé')} aria-label={tr('Ville, adresse ou mot-clé')} />
                <button className="hw-btn gold" type="submit">
                  {tr('Rechercher')}
                </button>
              </form>
            ) : null}
          </div>
        </section>

        <section className="hw-wrap hw-overlap" id="services">
          <ServicesGrid />
        </section>

        {sectionOrder.map((k) => (
          <Fragment key={k}>{SECTION_RENDER[k]}</Fragment>
        ))}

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
      <link rel="stylesheet" href="/assets/website/palette.css" precedence="haven-palette" />
      {site.search ? <link rel="stylesheet" href="/assets/website/search.css" precedence="haven-palette" /> : null}
      <style href="haven-vitrine-fields" precedence="haven-site">
        {'.hw-site .hw-field{border:1px solid var(--hw-line);background:#fff;color:#202832;padding:11px 10px;font:inherit;font-size:14px;width:100%;border-radius:0}' +
          /* On mobile the service cards keep a tall min-height meant for the 4-up
             desktop row, leaving a lot of empty space; let them fit their content. */
          '@media(max-width:760px){.hw-site .hw-service{min-height:0}.hw-site .hw-service p{min-height:0}}'}
      </style>
      <script dangerouslySetInnerHTML={{ __html: "document.body.classList.add('hw-site')" + (lang === 'en' ? ";document.documentElement.lang='en'" : '') }} />
      <div id="app" lang={lang === 'en' ? 'en' : undefined} data-site-title={title} data-haven-layout={layout} data-haven-hero-align={design?.heroAlign} data-haven-custom-palette={hex(palette.primary ?? '') || hex(palette.secondary ?? '') ? 'true' : undefined} style={appStyle}>
        <Header tenant={tenant} title={title} meta={meta} logo={logoUrl} navigation={publishedStudio?.navigation} />
        {design?.customCss && <style>{design.customCss}</style>}
        <main id="hw-main">{pageCopy && (pageCopy.title || pageCopy.intro) && <section className="hw-section hw-wrap"><h1>{tr(pageCopy.title)}</h1><p>{tr(pageCopy.intro)}</p></section>}{body}</main>
        <MlsNotices extra={marketNotices} />
        <Footer meta={meta} tenant={tenant} city={heroCity} logo={logoUrl} />
        <StorefrontOverlays
          tenant={tenant}
          properties={allProps.map((property) => ({ id: property.id, address: property.address, city: property.city }))}
          contact={meta.contact}
          visits={meta.visits}
          sellers={meta.sellers}
          articles={ARTICLES.map((a) => ({ k: tr(a.k), t: tr(a.t), body: a.body.map((text) => tr(text)) }))}
          lang={siteLang()}
        />
        {typeof sp.studio !== 'string' && publishedStudio?.content && <PublishedSiteContent content={publishedStudio.content} view={view} translated={lang !== 'fr'} />}
        {typeof sp.studio === 'string' && <StudioLivePreview tenant={tenant} token={sp.studio} view={view} />}
      </div>
    </>
  );
}
