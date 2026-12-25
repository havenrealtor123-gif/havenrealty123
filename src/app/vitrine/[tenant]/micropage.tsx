import type { CSSProperties, ReactNode } from 'react';
import { createAdminClient } from '../../../lib/supabase/admin';
import {
  areaName, featuredListings, groupAreas, listingFacts, listingPrice, listingTitle, phoneLink, placeLabel,
  smallPath, SOCIALS, whatsappLink, type Area, type MicropageListing,
} from '../../../core/micropage';
import { shortPrice } from '../../../core/i18n';
import {
  featureLabels, filterCount, PAGE_SIZE, pricesReversed, readCriteria, searchListings, writeCriteria, type Criteria,
} from '../../../core/listing-search';
import { siteLang, tr } from './lang';
import { listPhotos, listThumbs } from './listing-photos';
import { one, signMedia, type Micropage, type Search } from './micropage-data';
import { themeVars } from '../../../core/micropage-theme';
import { allFonts, micropageFonts } from './micropage-fonts';
import { MicropageMap, MicropageRequests } from './micropage-client';
import { MicropageGallery } from './micropage-gallery';
import { asListing, criteriaText, marketId, marketKey, marketNotice, noticesFor, openListing, PROBLEMS, searchPublic, siteSearch, type PublicResults, type SiteSearch } from '../../../lib/mls/market';
import type { NormalizedListing } from '../../../lib/mls/types';
import { Consent, ListedBy, MlsNotices, Person, setNotices, STATUS } from './property-search';
import { createAlert } from './search-actions';
import { visitorKey } from './visitor';
import { MicropageHandovers, type Album } from './micropage-handovers';
import { MicropageQuotes } from './micropage-quotes';
import { MicropageResultsMap, type MapItem } from './micropage-results-map';
import { MicropageSearch, MicropageSort } from './micropage-search';

export { loadMicropage } from './micropage-data';

/**
 * The "Micropage" site type. Rendered on the server from the agent's published
 * content and live listings; the three models share the same blocks and data and
 * differ by their identity header, their featured layout and micropage.css.
 */

const ICONS: Record<string, string> = {
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  whatsapp: '<path d="M3 21l1.7-4.6A8.5 8.5 0 1 1 8 19.5z"/><path d="M9 9.500c0 3 2.500 5.500 5.500 5.500l1-1.500-2-1-1 .8a5 5 0 0 1-1.800-1.800l.8-1-1-2z"/>',
  facebook: '<circle cx="12" cy="12" r="9"/><path d="M12.500 21v-9.500a2.500 2.500 0 0 1 2.500-2.500h.5M9.500 13h5"/>',
  instagram: '<rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="12" cy="12" r="3.500"/><path d="M16.500 7.500v.01"/>',
  linkedin: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 11v5M8 8v.01M12 16v-5M16 16v-3a2 2 0 0 0-4 0"/>',
  tiktok: '<path d="M13 4v10.500a3.500 3.500 0 1 1-3.500-3.500M13 4c.3 2.800 2 4.500 5 4.800"/>',
  youtube: '<rect x="3" y="6" width="18" height="12" rx="4"/><path d="M10.500 9.500l4 2.500-4 2.500z"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  go: '<path d="M7 17L17 7M9 7h8v8"/>',
  next: '<path d="M9 6l6 6-6 6"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  card: '<rect x="5" y="3" width="15" height="18" rx="2"/><circle cx="12.500" cy="10" r="2.500"/><path d="M8.500 17a4 4 0 0 1 8 0M3 8h2M3 12h2M3 16h2"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500a2 2 0 0 0 4 0"/>',
  save: '<path d="M12 4v11M8 11l4 4 4-4M5 20h14"/>',
  type: '<path d="M3 11l9-7 9 7M5.500 9.500V20h13V9.500M10 20v-6h4v6"/>',
  size: '<path d="M3 16.500L16.500 3 21 7.500 7.500 21zM7 12.500l2 2M10 9.500l2.500 2.500M13 6.500l2 2"/>',
  rooms: '<path d="M4 20h16M7 20V4h10v16M13.500 12v.01"/>',
  bed: '<path d="M3 19v-7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v7M3 16h18M5 10V6a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v4M8 10V8h8v2"/>',
  bath: '<path d="M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM6 12V6a2 2 0 0 1 4 0M8.500 6h3M7 19l-1 2M17 19l1 2"/>',
  star: '<path d="M12 3l2.700 5.700 6.300.800-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8z"/>',
};
const Ico = ({ name }: { name: string }) => <svg viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />;

type Query = Record<string, string> | [string, string][];
/** Another order at every visit, so that each family gets its turn in front. */
function shuffled<T>(items: T[]): T[] {
  const all = [...items];
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  return all;
}

type Tools = {
  page: Micropage;
  link: (query?: Query) => string;
  thumbs: Map<string, string>;
  photo: string;
  cover: string;
  /** The current search, kept from the results to a listing and back. */
  criteria: Criteria;
  /** What the agent's licence and settings open: all closed for an agent without MLS. */
  site: SiteSearch;
};

const FALLBACK = '/assets/website/architecture.svg';
// eslint-disable-next-line @next/next/no-img-element
const Img = ({ src, alt = '' }: { src?: string; alt?: string }) => <img src={src || FALLBACK} alt={alt} />;

function Portrait({ photo, name }: { photo: string; name: string }) {
  const initials = name.split(/\s+/).slice(0, 2).map((word) => word[0] ?? '').join('').toUpperCase();
  return photo ? <Img src={photo} alt={name} /> : <span className="mp-initials" aria-hidden="true">{initials}</span>;
}

function Action({ icon, label, href, end = 'next', main = false, open, property, download }: {
  icon: string; label: string; href: string; end?: string; main?: boolean; open?: 'visite' | 'contact'; property?: string; download?: boolean;
}) {
  const external = href.startsWith('https:');
  return (
    <a className={main ? 'mp-btn is-main' : 'mp-btn'} href={href} data-mp-open={open} data-mp-property={property}
      download={download || undefined} target={external ? '_blank' : undefined} rel={external ? 'noreferrer' : undefined}>
      <Ico name={icon} /><span>{label}</span><Ico name={end} />
    </a>
  );
}

/** Models whose first screen already holds every contact action. */
const gathered = (t: Tools) => t.page.layout === 'riviera' || t.page.layout === 'mosaique';
/** Name size, in % of its column, so that the longest word always fits. */
const fit = (name: string) => ({ '--fit': Math.min(16, 175 / Math.max(...name.split(/\s+/).map((word) => word.length), 1), 420 / Math.max(name.length, 1)).toFixed(1) }) as CSSProperties;

const Visit = ({ t, main, property }: { t: Tools; main?: boolean; property?: string }) => t.page.visits ? (
  <Action icon="calendar" label={tr('Programmer une visite')} main={main} open="visite" property={property}
    href={t.link({ view: 'contact', form: 'visite', ...(property ? { bien: property } : {}) })} />
) : null;

function Contacts({ t, property, call = true }: { t: Tools; property?: string; call?: boolean }) {
  const { content, contact } = t.page;
  return (
    <>
      {contact ? <Action icon="mail" label={tr('Me contacter')} open="contact" property={property} href={t.link({ view: 'contact', ...(property ? { bien: property } : {}) })} /> : null}
      {call && phoneLink(content.phone) ? <Action icon="phone" label={tr('Appeler')} href={phoneLink(content.phone)} /> : null}
      {whatsappLink(content.whatsapp) ? <Action icon="whatsapp" label="WhatsApp" end="go" href={whatsappLink(content.whatsapp)} /> : null}
    </>
  );
}

const Vcard = ({ t }: { t: Tools }) => {
  const query = new URLSearchParams(t.page.previewQuery).toString();
  return <Action icon="card" label={tr('Enregistrer mon contact')} end="save" download href={`/vitrine/${t.page.tenant}/contact${query ? `?${query}` : ''}`} />;
};

function Social({ t }: { t: Tools }) {
  const { content } = t.page;
  const items = [
    { icon: 'phone', label: tr('Téléphone'), href: phoneLink(content.phone) },
    { icon: 'whatsapp', label: 'WhatsApp', href: whatsappLink(content.whatsapp) },
    ...SOCIALS.map(({ key, label }) => ({ icon: key as string, label: label as string, href: content.socials[key] })),
  ].filter((item) => item.href);
  if (!items.length) return null;
  return (
    <nav className="mp-social" aria-label={tr('Me joindre')}>
      {items.map((item) => (
        <a key={item.icon} href={item.href} aria-label={item.label} target={item.href.startsWith('https:') ? '_blank' : undefined} rel="noreferrer">
          <Ico name={item.icon} />
        </a>
      ))}
    </nav>
  );
}

function Identity({ t }: { t: Tools }) {
  const { content, layout } = t.page;
  const who = (
    <div className="mp-who" style={gathered(t) ? fit(content.name) : undefined}>
      <h1>{content.name}</h1>
      {content.intro ? <p className="mp-lines">{content.intro}</p> : null}
    </div>
  );
  const all = <Action icon="home" label={tr('Voir tous les biens disponibles')} end="go" main href={t.link({ view: 'properties' })} />;
  if (layout === 'immersion') return (
    <header className="mp-id">
      <div className="mp-portrait"><Portrait photo={t.photo || t.cover} name={content.name} /></div>
      {who}<Social t={t} />{all}
      <div className="mp-stack mp-wide"><Visit t={t} /></div>
    </header>
  );
  if (layout === 'carnet') return (
    <header className="mp-id">
      <div className="mp-banner"><Img src={t.cover} /></div>
      <div className="mp-head"><div className="mp-portrait"><Portrait photo={t.photo} name={content.name} /></div>{who}</div>
      <div className="mp-side"><Social t={t} />{all}<div className="mp-stack mp-wide"><Visit t={t} /></div></div>
    </header>
  );
  if (layout === 'riviera') return (
    <header className="mp-id">
      <div className="mp-inner">
        <div className="mp-portrait"><Portrait photo={t.photo} name={content.name} /></div>
        {who}<Social t={t} />
        <div className="mp-stack">{all}<Visit t={t} /></div>
        <div className="mp-stack mp-wide"><Contacts t={t} /><Vcard t={t} /></div>
      </div>
    </header>
  );
  if (layout === 'mosaique') return (
    <header className="mp-id">
      <div className="mp-hello">{who}<Social t={t} /></div>
      <div className="mp-portrait"><Portrait photo={t.photo} name={content.name} /></div>
      {all}
      <div className="mp-tiles"><span className="mp-geo" aria-hidden="true" /><Visit t={t} /><Contacts t={t} /><Vcard t={t} /></div>
    </header>
  );
  return (
    <header className="mp-id">
      <div className="mp-cover"><Img src={t.cover} /></div>
      <div className="mp-face"><Portrait photo={t.photo} name={content.name} /></div>
      {who}<Social t={t} />{all}
      <div className="mp-stack mp-wide"><Visit t={t} /><Contacts t={t} /><Vcard t={t} /></div>
    </header>
  );
}

const detail = (t: Tools, p: MicropageListing): Query => [['view', 'detail'], marketKey(p.id) ? ['mls', marketKey(p.id)] : ['id', p.id], ...writeCriteria(t.criteria)];

function Listing({ t, p, lead = false, style }: { t: Tools; p: MicropageListing; lead?: boolean; style?: CSSProperties }) {
  return (
    <a className={lead ? 'mp-card is-lead' : 'mp-card'} style={style} href={t.link(detail(t, p))}>
      <span className="mp-pic"><Img src={t.thumbs.get(p.id)} /><span className="mp-tag">{p.transaction === 'Location' ? tr('À louer') : tr('À vendre')}</span></span>
      <span className="mp-info">
        <h3>{listingTitle(p, siteLang())}</h3>
        <span className="mp-place">{placeLabel(p)}</span>
        <span className="mp-facts">{listingFacts(p, t.page.locale.unit, siteLang()).map((fact) => <span key={fact.icon} title={fact.label}><Ico name={fact.icon} />{fact.icon === 'type' ? null : <span className="mp-sr">{fact.label}{siteLang() === 'en' ? ': ' : ' : '}</span>}{fact.value}</span>)}</span>
        {p.description ? <span className="mp-desc">{p.description}</span> : null}
        <span className="mp-price">{listingPrice(p, t.page.locale.currency, siteLang())}</span>
        <ListedBy id={p.id} />
      </span>
    </a>
  );
}

// Featured listings always fill their rows: columns for Riviera, twelfths for Mosaïque.
const COLUMNS = [0, 2, 2, 3, 4, 3, 3, 4, 4];
const SPANS = [[], [12], [7, 5], [6, 3, 3], [7, 5, 5, 7], [6, 3, 3, 7, 5], [6, 3, 3, 3, 3, 6], [6, 3, 3, 7, 5, 5, 7], [7, 5, 5, 7, 6, 3, 3, 12]];

function Featured({ t, items }: { t: Tools; items: MicropageListing[] }) {
  if (t.page.layout === 'immersion') return (
    <div className="mp-reel" tabIndex={0} role="group" aria-label={tr('Biens à la une')}>{items.map((p) => <Listing key={p.id} t={t} p={p} />)}</div>
  );
  if (t.page.layout === 'carnet' && items.length > 1) return (
    <div className="mp-spread">
      <Listing t={t} p={items[0]} lead />
      <div className="mp-rows">{items.slice(1).map((p) => <Listing key={p.id} t={t} p={p} />)}</div>
    </div>
  );
  if (t.page.layout === 'riviera') return <div className="mp-list" style={{ '--cols': COLUMNS[items.length] } as CSSProperties}>{items.map((p) => <Listing key={p.id} t={t} p={p} />)}</div>;
  if (t.page.layout === 'mosaique') return <div className="mp-list">{items.map((p, i) => <Listing key={p.id} t={t} p={p} style={{ '--span': SPANS[items.length]?.[i] } as CSSProperties} />)}</div>;
  return <div className="mp-list">{items.map((p) => <Listing key={p.id} t={t} p={p} lead={t.page.layout === 'carnet'} />)}</div>;
}

function Search({ t, compact, area }: { t: Tools; compact?: boolean; area?: string }) {
  const { listings, locale, tenant, previewQuery } = t.page;
  const places = [...new Set(listings.flatMap((p) => [p.city.trim(), p.neighborhood.trim()]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  // The home form starts on what the agent offers: "Louer" when every listing is a rental.
  const transaction = compact ? t.criteria.transaction : listings.length && listings.every((p) => p.transaction === 'Location') ? 'Location' : 'Vente';
  return (
    <MicropageSearch lang={siteLang()} action={`/vitrine/${tenant}`} compact={compact} places={places} currency={locale.currency}
      criteria={{ ...t.criteria, transaction }} keep={[['view', 'properties'], ...(area ? [['secteur', area] as [string, string]] : []), ...Object.entries(previewQuery)]} />
  );
}

const count = (n: number) => tr(n > 1 ? '{n} biens' : '{n} bien', { n });

function Home({ t, areas, featured, albums }: { t: Tools; albums: Album[]; areas: (Area & { url?: string })[]; featured: MicropageListing[] }) {
  const { content, layout } = t.page;
  const quotes = content.testimonials;
  const hasFigure = Boolean(content.figure.value);
  const quoteCards = quotes.map((quote, index) => (
    <figure className="mp-quote" key={index}>
      {quote.rating ? <span className="mp-stars" role="img" aria-label={tr('{n} sur 5', { n: quote.rating })}>{Array.from({ length: quote.rating }, (_, i) => <Ico key={i} name="star" />)}</span> : null}
      <blockquote className="mp-lines">{quote.text}</blockquote>
      {quote.author || quote.role ? <figcaption className="mp-soft">{[quote.author, quote.role].filter(Boolean).join(', ')}</figcaption> : null}
    </figure>
  ));
  return (
    <div className="mp-in">
      <Identity t={t} />
      <main className="mp-main">
        {t.page.listings.length || t.site.idx ? <section className="mp-find"><h2>{tr('Trouvez votre bien')}</h2><Search t={t} /></section> : null}
        {featured.length ? <section><h2>{tr('Biens à la une')}</h2><Featured t={t} items={featured} /></section> : null}
        {areas.length ? (
          <section>
            <h2>{tr('Explorez les secteurs couverts par votre agent immobilier')}</h2>
            <div className="mp-areas">
              {areas.map((area) => (
                <a className="mp-area" key={area.key} href={t.link({ view: 'properties', secteur: area.key })}>
                  <span><Img src={area.url} /></span>
                  <span><h3>{area.name}</h3><small>{count(area.listings.length)}</small></span>
                </a>
              ))}
            </div>
          </section>
        ) : null}
        {albums.length ? <MicropageHandovers albums={albums} lang={siteLang()} /> : null}
        {t.page.visits && !gathered(t) ? <div className="mp-narrow"><Visit t={t} main /></div> : null}
        {gathered(t) && !hasFigure && !quotes.length ? null : <div className={hasFigure && quotes.length ? 'mp-pair' : 'mp-pair is-single'}>
          {hasFigure ? <div className="mp-figure"><strong>{content.figure.value}</strong><span className="mp-soft">{content.figure.label}</span></div> : null}
          {gathered(t) ? null : <div className="mp-stack mp-narrow"><Contacts t={t} /></div>}
          {quotes.length > 1 ? <MicropageQuotes lang={siteLang()} quotes={quoteCards.map((body, index) => ({ body, length: quotes[index].text.length }))} />
            : quotes.length ? <div className="mp-quotes">{quoteCards}</div> : null}
          {layout === 'mosaique' ? <span className="mp-geo is-square" aria-hidden="true" /> : null}
        </div>}
        {layout === 'riviera' ? <div className="mp-stack mp-narrow"><Contacts t={t} call={false} /></div> : null}
        {layout === 'essentiel' || gathered(t) ? null : <div className="mp-stack mp-duo mp-wide"><Contacts t={t} /><Vcard t={t} /></div>}
        <div className="mp-narrow"><Vcard t={t} /></div>
        <p className="mp-foot">{tr('Créé avec Haven')}</p>
      </main>
    </div>
  );
}

const HomeLink = ({ t }: { t: Tools }) => (
  <a className="mp-home" href={t.link()} aria-label={tr('Aller à l’accueil')}><Ico name="home" /><span className="mp-home-long">{tr('Aller à l’accueil')}</span><span className="mp-home-short">{tr('Accueil')}</span></a>
);

const Top = ({ t, to, label }: { t: Tools; to?: Query; label: string }) => (
  <nav className="mp-back" aria-label={tr('Navigation')}>
    {to ? <a href={t.link(to)}><Ico name="back" />{label}</a> : <span />}
    <HomeLink t={t} />
  </nav>
);

/** "Me prévenir des nouveaux biens": the search on screen, kept for the visitor. */
function Alert({ t, area, status }: { t: Tools; area?: Area; status: string }) {
  const criteria = { ...t.criteria, place: t.criteria.place || area?.name || '', sort: 'recents' };
  return (
    <details className="mp-alert" id="alerte" open={Boolean(status)}>
      <summary><Ico name="bell" />{tr('Me prévenir des nouveaux biens')}</summary>
      {Object.hasOwn(STATUS, status) ? <p className={status === 'ok' || status === 'connue' ? 'mp-told' : 'mp-status'} role="status">{tr(STATUS[status])}</p> : null}
      <p className="mp-soft">{tr('Votre agent sera prévenu dès qu’un nouveau bien correspondra à la recherche ci-dessus.')}</p>
      <form action={createAlert}>
        <input type="hidden" name="tenant" value={t.page.tenant} /><input type="hidden" name="query" value={criteriaText(criteria)} />
        <Person />
        <Consent text={tr('J’accepte que mes coordonnées et ma recherche soient conservées pour recevoir ces alertes. Je peux les arrêter à tout moment auprès de mon agent.')} />
        {t.page.preview ? <p className="mp-soft">{tr('Ceci est un aperçu : l’alerte se crée sur le site en ligne.')}</p> : null}
        <button className="mp-btn is-main mp-go" disabled={t.page.preview}><span>{tr('Créer mon alerte')}</span></button>
      </form>
    </details>
  );
}

function Listings({ t, areas, selected, found, items, shown, market, total: all, problem, number, pages, alert }: {
  t: Tools; areas: Area[]; selected?: Area; found: MicropageListing[]; items: MicropageListing[]; number: number; pages: number; alert: string;
  /** On this page: the agent's listings, then those of the other agencies. */
  shown: MicropageListing[]; market: MicropageListing[]; total: number; problem: PublicResults['problem'];
}) {
  const open = Boolean(t.site.idx);
  const { criteria, page } = t;
  const searching = filterCount(criteria) > 0;
  const kept = writeCriteria(criteria);
  const to = (secteur?: string, sheet = 1): Query => [['view', 'properties'], ...(secteur ? [['secteur', secteur] as [string, string]] : []), ...kept, ...(sheet > 1 ? [['page', String(sheet)] as [string, string]] : [])];
  const inside = (area: Area) => area.listings.filter((p) => found.includes(p)).length;
  const chips = areas.filter((area) => area.key === selected?.key || inside(area) > 0);
  const placed = [...items, ...market];
  const located = placed.filter((p) => p.latitude !== null && p.longitude !== null);
  const pins: MapItem[] = located.map((p) => ({
    id: p.id, href: t.link(detail(t, p)), title: listingTitle(p, siteLang()), place: placeLabel(p), price: listingPrice(p, page.locale.currency, siteLang()),
    pin: shortPrice(p.price, page.locale.currency, siteLang()), thumb: t.thumbs.get(p.id) ?? '', latitude: p.latitude!, longitude: p.longitude!, area: p.location_mode === 'area',
  }));
  const unplaced = placed.length - located.length;
  const zone = criteria.zone;
  const mapped = pins.length > 0 || zone.length > 0; // an empty zone stays on the map, to be cleared or redrawn
  const total = problem && t.site.only ? '' : tr(all > 1 ? '{n} biens trouvés' : '{n} bien trouvé', { n: all });
  const list = (cards: MicropageListing[]) => <div className="mp-list">{cards.map((p) => <Listing key={p.id} t={t} p={p} />)}</div>;
  return (
    <div className={mapped ? 'mp-page has-map' : 'mp-page'}>
      <main className="mp-main">
        <div className="mp-phead">
          <h1>{searching && all ? total : searching ? tr('Résultats de recherche') : selected ? tr('Biens à {name}', { name: selected.name }) : tr('Tous les biens disponibles')}</h1>
          <HomeLink t={t} />
        </div>
        {page.listings.length || open ? <Search key={kept.join()} t={t} compact area={selected?.key} /> : null}
        {areas.length > 1 && !(open && criteria.place) && (chips.length > 1 || selected) ? (
          <nav className="mp-chips" aria-label={tr('Secteurs')}>
            <a href={t.link(to())} aria-current={selected ? undefined : 'true'}>{open ? tr('Tous') : tr('Tous ({n})', { n: found.length })}</a>
            {chips.map((area) => <a key={area.key} href={t.link(to(area.key))} aria-current={area.key === selected?.key ? 'true' : undefined}>{open ? area.name : <>{area.name} ({inside(area)})</>}</a>)}
          </nav>
        ) : null}
        {problem ? <p className="mp-soft" role="status">{tr(PROBLEMS[problem][t.site.only ? 'without' : 'with'])}</p> : null}
        {all || zone.length ? (
          <div className="mp-results">
            <div className="mp-tools">
              <p className="mp-soft">{searching ? selected?.name : total}{searching ? <a href={t.link({ view: 'properties' })}>{tr('Effacer les filtres')}</a> : null}</p>
              <MicropageSort lang={siteLang()} value={criteria.sort} />
            </div>
            <div className="mp-found">
              {all ? <>
                {open && shown.length ? <h2>{tr('Les biens de votre agent ({n})', { n: items.length })}</h2> : null}
                {shown.length ? list(shown) : null}
                {market.length ? <>{t.site.only ? null : <h2>{tr('Autres biens du MLS ({n})', { n: all - items.length })}</h2>}{list(market)}</> : null}
              </> : (
                <div className="mp-empty">
                  <h2>{pricesReversed(criteria) ? tr('Le prix minimum dépasse le prix maximum.') : tr('Aucun bien dans cette zone')}</h2>
                  <p className="mp-soft">{tr('Dessinez une zone plus grande, effacez-la, ou changez les filtres.')}</p>
                </div>
              )}
              {pages > 1 ? (
                <nav className="mp-pages" aria-label={tr('Pages')}>
                  {number > 1 ? <a rel="prev" href={t.link(to(selected?.key, number - 1))}><Ico name="back" />{tr('Précédent')}</a> : <span />}
                  <span className="mp-soft">{tr('Page {n} sur {total}', { n: number, total: pages })}</span>
                  {number < pages ? <a rel="next" href={t.link(to(selected?.key, number + 1))}>{tr('Suivant')}<Ico name="next" /></a> : <span />}
                </nav>
              ) : null}
              {pins.length && unplaced ? <p className="mp-soft mp-unplaced">{tr(unplaced > 1 ? '{n} biens sans position précisée ne figurent que dans la liste.' : '{n} bien sans position précisée ne figure que dans la liste.', { n: unplaced })}</p> : null}
              {pins.length && all > placed.length ? <p className="mp-soft mp-unplaced">{tr('La carte montre les biens de votre agent et ceux du MLS affichés sur cette page.')}</p> : null}
            </div>
            {mapped ? <MicropageResultsMap lang={siteLang()} items={pins} zone={zone} total={all} /> : null}
          </div>
        ) : problem && t.site.only ? null : searching ? (
          <div className="mp-empty">
            <h2>{pricesReversed(criteria) ? tr('Le prix minimum dépasse le prix maximum.') : tr('Aucun bien ne correspond à votre recherche')}</h2>
            <p className="mp-soft">{tr('Modifiez ou effacez les filtres, ou contactez votre agent.')}</p>
            <a className="mp-link" href={t.link({ view: 'properties' })}>{tr('Effacer les filtres')}</a>
            {page.contact ? <Action icon="mail" label={tr('Me contacter')} open="contact" href={t.link({ view: 'contact' })} /> : null}
          </div>
        ) : (
          <div className="mp-empty"><h2>{tr('Aucun bien disponible pour le moment')}</h2><p className="mp-soft">{tr('Contactez votre agent : de nouveaux biens arrivent régulièrement.')}</p></div>
        )}
        {t.site.alerts ? <Alert t={t} area={selected} status={alert} /> : null}
      </main>
    </div>
  );
}

function Detail({ t, p, photos }: { t: Tools; p: MicropageListing; photos: string[] }) {
  const { content, locale } = t.page;
  const title = listingTitle(p, siteLang());
  const place = `${p.transaction === 'Location' ? tr('À louer') : tr('À vendre')} · ${placeLabel(p)}`;
  const price = listingPrice(p, locale.currency, siteLang());
  return (
    <div className="mp-page">
      <Top t={t} to={[['view', 'properties'], ...writeCriteria(t.criteria)]} label={filterCount(t.criteria) ? tr('Résultats de recherche') : tr('Tous les biens')} />
      <div className="mp-detail">
        <main className="mp-main">
          <MicropageGallery lang={siteLang()} photos={photos.length ? photos : [FALLBACK]} zoom={photos.length > 0} title={title} />
          <div className="mp-ask mp-narrow"><h1>{title}</h1><span className="mp-soft">{place}</span><span className="mp-big">{price}</span><Visit t={t} main property={p.id} /></div>
          <dl className="mp-specs">{listingFacts(p, locale.unit, siteLang()).map((fact) => <div key={fact.icon}><dt><Ico name={fact.icon} />{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>
          {featureLabels(p.features).length ? <section><h2>{tr('Caractéristiques')}</h2><ul className="mp-tags">{featureLabels(p.features).map((label) => <li key={label}>{tr(label)}</li>)}</ul></section> : null}
          {p.description ? <section><h2>{tr('Description')}</h2><p className="mp-soft mp-lines">{p.description}</p></section> : null}
          <section>
            <h2>{tr('Localisation')}</h2>
            <p>{[p.address, placeLabel(p)].filter(Boolean).join(', ')}</p>
            <ListedBy id={p.id} full />
            {p.latitude !== null && p.longitude !== null ? <MicropageMap lang={siteLang()} latitude={p.latitude} longitude={p.longitude} exact={p.location_mode === 'exact'} label={p.address ?? areaName(p)} /> : null}
          </section>
        </main>
        <aside className="mp-ask">
          <div className="mp-ask mp-wide mp-plain"><h1>{title}</h1><span className="mp-soft">{place}</span><span className="mp-big">{price}</span><Visit t={t} main property={p.id} /></div>
          <Contacts t={t} property={p.id} />
          <div className="mp-agent"><span><Portrait photo={t.photo} name={content.name} /></span><strong>{content.name}</strong></div>
        </aside>
      </div>
    </div>
  );
}

export async function MicropageView({ page, sp }: { page: Micropage; sp: Search }) {
  const { tenant, content, listings, layout } = page;
  const admin = createAdminClient();
  const [notices, site] = await Promise.all([noticesFor(admin, tenant, listings.map((p) => p.id)), siteSearch(admin, tenant, await visitorKey())]);
  const { idx } = site;
  /** Every listing of another agency comes with its notice: cards and page foot read it from there. */
  const fromMarket = (l: NormalizedListing) => { notices.set(marketId(l.key), marketNotice(l, idx!.config)); return asListing(l, page.locale.unit); };
  setNotices(notices);
  const view = one(sp.view);
  const link = (query: Query = {}) => {
    const search = new URLSearchParams([...(Array.isArray(query) ? query : Object.entries(query)), ...Object.entries(page.previewQuery)]).toString();
    return `/vitrine/${tenant}${search ? `?${search}` : ''}`;
  };
  const allAreas = groupAreas(listings, content.areas);
  const areas = allAreas.filter((area) => !area.hidden);
  const media = await signMedia([content.photo, content.cover, ...areas.map((area) => area.image)]);
  const base = { page, link, site, photo: media.get(content.photo) ?? '', cover: media.get(content.cover) ?? '', criteria: readCriteria(view === 'properties' || view === 'featured' || view === 'detail' ? sp : {}) };

  const wantedId = view === 'detail' && one(sp.mls) ? marketId(one(sp.mls)) : one(sp.id) || one(sp.bien);
  const other = await openListing(admin, idx, marketKey(wantedId));
  const current = other ? fromMarket(other) : listings.find((p) => p.id === wantedId);
  let body: ReactNode;
  if (view === 'detail') {
    const t: Tools = { ...base, thumbs: new Map() };
    body = current ? <Detail t={t} p={current} photos={other ? [...new Set(other.photos.map((photo) => photo.url))] : await listPhotos(admin, tenant, current.id)} /> : (
      <div className="mp-page">
        <Top t={t} label={content.name} />
        <main className="mp-empty"><h1>{tr('Ce bien n’est plus disponible')}</h1><p className="mp-soft">{tr('Il est peut-être vendu, loué ou retiré de la vente.')}</p><Action icon="home" label={tr('Voir tous les biens disponibles')} end="go" main href={link({ view: 'properties' })} /></main>
      </div>
    );
  } else if (view === 'properties' || view === 'featured') {
    // Areas only know the agent's own listings: once the MLS is open, a typed place replaces them.
    const key = idx && base.criteria.place ? '' : one(sp.secteur);
    const selected = key ? allAreas.find((area) => area.key === key) ?? { key, name: tr('ce secteur'), city: '', image: '', hidden: true, listings: [] } : undefined;
    const reachable = !(pricesReversed(base.criteria) || (selected && !allAreas.includes(selected)));
    // The MLS alone: the agent's listings come with the others, not before them.
    const found = searchListings(site.only && reachable ? [] : listings, base.criteria, page.locale.unit, siteLang());
    const items = selected ? found.filter((p) => selected.listings.includes(p)) : found;
    const wanted = Math.max(1, Math.floor(Number(one(sp.page))) || 1);
    const reach = reachable ? idx : null;
    const search = (sheet: number) => searchPublic(admin, reach, listings, base.criteria, { locale: page.locale, lang: siteLang(), page: sheet, size: PAGE_SIZE, area: selected, only: site.only });
    let results = reach ? await search(wanted) : null;
    const total = results?.total ?? items.length;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const number = Math.min(pages, wanted);
    if (results && number !== wanted) results = await search(number);
    const market = results?.market ?? [];
    const cards = market.map(fromMarket);
    const start = (number - 1) * PAGE_SIZE;
    // Photos of this page, then of the first pins of the map.
    const pictured = [...new Set([...items.slice(start, start + PAGE_SIZE), ...items.slice(0, 60)].map((p) => p.id))];
    const thumbs = await listThumbs(admin, tenant, pictured);
    for (const l of market) thumbs.set(marketId(l.key), l.photos[0]?.thumb || l.photos[0]?.url || '');
    body = <Listings t={{ ...base, thumbs }} areas={areas} selected={selected} found={found} items={items} shown={items.slice(start, start + PAGE_SIZE)} market={cards} total={total} problem={results?.problem ?? ''} number={number} pages={pages} alert={one(sp.alerte)} />;
  } else {
    // Any other address of the full website (services, blog…) lands on the micropage home.
    const featured = featuredListings(listings, content.featured);
    const covers = areas.filter((area) => !media.get(area.image)).map((area) => area.listings[0].id);
    const thumbs = await listThumbs(admin, tenant, [...new Set([...featured.map((p) => p.id), ...covers])]);
    // The draft preview also shows the albums still waiting for the people's agreement.
    const shown = content.handovers.filter((album) => !album.hidden && album.caption && (album.consent || page.preview));
    const pictures = await signMedia(shown.flatMap((album) => album.photos.flatMap((path, i) => (i ? [path] : [path, smallPath(path)]))));
    const albums = shuffled(shown).map(({ id, caption, photos }): Album => {
      const found = photos.map((path) => pictures.get(path)).filter((url): url is string => Boolean(url));
      return { id, caption, cover: pictures.get(smallPath(photos[0] ?? '')) ?? found[0] ?? '', photos: found };
    }).filter((album) => album.photos.length);
    body = <Home albums={albums} t={{ ...base, thumbs }} featured={featured} areas={areas.map((area) => ({ ...area, url: media.get(area.image) || thumbs.get(area.listings[0].id) }))} />;
  }

  const vars = themeVars(layout, content.theme);
  const theme = Object.keys(vars).length ? (vars as CSSProperties) : undefined;
  return (
    <>
      <link rel="stylesheet" href="/assets/micropage/micropage.css" precedence="haven-micropage" />
      {siteLang() === 'en' ? <script dangerouslySetInnerHTML={{ __html: "document.documentElement.lang='en'" }} /> : null}
      <div className={`mp ${page.preview || content.theme.font ? allFonts : micropageFonts[layout]}`} data-model={layout} data-font={content.theme.font || undefined} style={theme} lang={siteLang()}>
        {body}
        <MlsNotices />
        {view !== 'detail' ? (
          <nav className="mp-bar" aria-label={tr('Actions rapides')}>
            {phoneLink(content.phone) ? <a href={phoneLink(content.phone)}><Ico name="phone" />{tr('Appeler')}</a> : null}
            {whatsappLink(content.whatsapp) ? <a href={whatsappLink(content.whatsapp)} target="_blank" rel="noreferrer"><Ico name="whatsapp" />WhatsApp</a> : null}
            {page.visits ? <a href={link({ view: 'contact', form: 'visite' })} data-mp-open="visite"><Ico name="calendar" />{tr('Visite')}</a> : null}
          </nav>
        ) : null}
        {page.contact ? (
          <MicropageRequests
            lang={siteLang()}
            tenant={tenant}
            preview={page.preview}
            visits={page.visits}
            sellers={page.sellers}
            listings={[...(other && current ? [{ id: current.id, label: `${listingTitle(current, siteLang())} · MLS ${other.number}` }] : []), ...listings.map((p) => ({ id: p.id, label: p.title.trim() ? `${listingTitle(p, siteLang())}, ${areaName(p)}` : listingTitle(p, siteLang()) }))]}
            initial={view === 'contact' ? { form: one(sp.form) === 'visite' && page.visits ? 'visite' : 'contact', property: current?.id ?? '' } : null}
          />
        ) : null}
      </div>
    </>
  );
}
