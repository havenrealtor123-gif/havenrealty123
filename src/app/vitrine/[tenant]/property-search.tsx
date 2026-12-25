import { cache, type ReactNode } from 'react';
import { formatPrice, formatSurface, shortPrice } from '../../../core/i18n';
import { FEATURES, featureLabels, filterCount, pricesReversed, SEARCH_TYPES, SORTS, writeCriteria, type Criteria } from '../../../core/listing-search';
import type { MicropageListing } from '../../../core/micropage';
import { criteriaText, marketNotice, PROBLEMS, type Notice, type PublicResults, type SiteSearch } from '../../../lib/mls/market';
import type { MlsConfig, NormalizedListing } from '../../../lib/mls/types';
import type { AgentLocale } from '../../../lib/ui/format';
import { siteLang, tr } from './lang';
import { createAlert, requestMlsVisit } from './search-actions';
import { SearchMap, type SearchPin } from './property-search-map';

// HAVEN Property Search: one search for the five website models. It keeps their
// classes and colours, and works for an agent without any MLS.

/** Mandatory notices of the MLS listings of this page (one value per request, like the language). */
const page = cache((): { notices: Map<string, Notice> } => ({ notices: new Map() }));
export const setNotices = (notices: Map<string, Notice>) => { page().notices = notices; };

const updated = (date: string) => new Date(date).toLocaleDateString(siteLang() === 'en' ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
/** Fields HAVEN already writes in its own words; the others are shown under their MLS name. */
const WRITTEN = new Set(['ListOfficeName', 'ListOfficePhone', 'ListOfficeEmail', 'ListAgentFirstName', 'ListAgentLastName', 'ListAgentName', 'ListingId', 'ListingUpdateTimestamp', 'ModificationTimestamp']);
const readable = (name: string) => name.replace(/([a-z])([A-Z])/g, '$1 $2');
/** Listing office, logo and every field the MLS requires, on each card and page that shows an MLS listing. */
export function ListedBy({ id, notice = page().notices.get(id ?? ''), full: whole = false }: { id?: string; notice?: Notice; full?: boolean }) {
  if (!notice) return null;
  const full = whole || notice.full, asked = full ? notice.detail : notice.summary, wants = (...names: string[]) => names.some((name) => asked.includes(name));
  const contact = [full || wants('ListOfficePhone') ? notice.officePhone : '', full || wants('ListOfficeEmail') ? notice.officeEmail : ''].filter(Boolean).join(' · ');
  const others = asked.filter((name) => !WRITTEN.has(name) && notice.required[name]).map((name) => `${readable(name)}${siteLang() === 'en' ? ':' : ' :'} ${notice.required[name]}`);
  const date = notice.required.ListingUpdateTimestamp && !Number.isNaN(Date.parse(notice.required.ListingUpdateTimestamp)) ? notice.required.ListingUpdateTimestamp : notice.modified;
  return (
    <span className="hps-by" style={{ display: 'block', fontSize: 12, lineHeight: 1.5, margin: '6px 0' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {notice.logo?.url ? <img className="hps-logo" src={notice.logo.url} alt={notice.mls || 'MLS'} style={{ display: 'inline-block', height: 18, width: 'auto', maxWidth: 90, objectFit: 'contain', verticalAlign: 'middle', margin: '0 8px 0 0' }} /> : notice.logo?.text ? <strong>{notice.logo.text} · </strong> : null}
      {notice.demo ? <strong>{tr('DÉMONSTRATION, annonce fictive')} · </strong> : null}
      {tr('Proposé par {office}', { office: notice.office || tr('agence non communiquée') })}{(full || wants('ListAgentName', 'ListAgentLastName')) && notice.agent ? `, ${notice.agent}` : ''}{contact ? ` · ${contact}` : ''} · MLS {notice.number}
      {(full || wants('ListingUpdateTimestamp', 'ModificationTimestamp')) && date ? ` · ${tr('Mis à jour le {date}', { date: updated(date) })}` : ''}
      {others.length ? ` · ${others.join(' · ')}` : ''}
    </span>
  );
}
/** Official text and logo of each MLS shown on the page, once. */
export function MlsNotices({ extra = [] }: { extra?: Notice[] }) {
  const all = [...page().notices.values(), ...extra];
  const sources = [...new Map(all.map((n) => [`${n.mls}${n.disclaimer}`, n])).values()];
  if (!sources.length) return null;
  // The oldest reading: nothing on the page is older than what is announced.
  const latest = all.map((n) => n.read ?? '').filter(Boolean).sort().at(0);
  return (
    <aside className="hps-notices" aria-label={tr('Mentions du MLS')} style={{ maxWidth: 1180, margin: '0 auto', padding: '24px 20px', fontSize: 12, lineHeight: 1.6, opacity: 0.85 }}>
      {sources.map((n) => (
        <p key={`${n.mls}${n.disclaimer}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {n.logo?.url ? <img src={n.logo.url} alt={n.mls} style={{ maxHeight: 32, width: 'auto', verticalAlign: 'middle', marginRight: 10 }} /> : null}
          {n.disclaimer || tr('Annonces fournies par {mls}. Informations réputées fiables, non garanties.', { mls: n.mls || 'MLS' })}
          {latest ? ` ${tr('Données mises à jour le {date}.', { date: updated(latest) })}` : ''}
        </p>
      ))}
    </aside>
  );
}

/** Addresses of the former search (menu, neighbourhood cards, saved links) keep working. */
export function legacyQuery(sp: Record<string, string | string[] | undefined>) {
  const sort = { low: 'prix-asc', high: 'prix-desc' }[String(sp.sort ?? '')];
  return { ...sp, lieu: sp.lieu ?? sp.q, prix_max: sp.prix_max ?? sp.max, chambres: sp.chambres ?? sp.beds, tri: sp.tri ?? sort };
}

export function SearchForm({ home, criteria, currency, list = false, hero = false }: { home: string; criteria: Criteria; currency: string; list?: boolean; hero?: boolean }) {
  const unit = siteLang() === 'en' ? 'SQ FT' : 'm²';
  const least = (name: string, label: string, value: number) => (
    <label>{label}<select name={name} defaultValue={value || ''}><option value="">{tr('Indifférent')}</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}+</option>)}</select></label>
  );
  return (
    <form className={hero ? 'hw-filter hps is-hero' : 'hw-filter hps'} method="get" action={home} role="search" aria-label={tr('Critères de recherche')}>
      <input type="hidden" name="view" value="properties" />
      {list ? <input type="hidden" name="layout" value="list" /> : null}
      <fieldset className="hps-deal">
        <legend>{tr('Projet')}</legend>
        {[['', tr('Tous')], ['Vente', tr('Acheter')], ['Location', tr('Louer')]].map(([value, label]) => <label key={value}><input type="radio" name="transaction" value={value} defaultChecked={criteria.transaction === value} /><span>{label}</span></label>)}
      </fieldset>
      <label className="hps-place">{tr('Lieu')}<input name="lieu" defaultValue={criteria.place} maxLength={100} placeholder={tr('Ville, code postal, quartier ou adresse')} /></label>
      <label>{tr('Type de bien')}<select name="type" defaultValue={criteria.type}><option value="">{tr('Tous les types')}</option>{SEARCH_TYPES.map((type) => <option key={type} value={type}>{tr(type)}</option>)}</select></label>
      <label>{tr('Prix min. ({currency})', { currency })}<input name="prix_min" type="number" min={0} inputMode="numeric" defaultValue={criteria.min ?? ''} /></label>
      <label>{tr('Prix max. ({currency})', { currency })}<input name="prix_max" type="number" min={0} inputMode="numeric" defaultValue={criteria.max ?? ''} /></label>
      {least('chambres', tr('Chambres'), criteria.beds)}{least('bains', tr('Salles de bain'), criteria.baths)}
      {!hero ? <>
        <label>{tr('Trier par')}<select name="tri" defaultValue={criteria.sort}>{SORTS.map(({ key, label }) => <option key={key} value={key}>{tr(label)}</option>)}</select></label>
        <details className="hps-more" open={criteria.features.length > 0 || criteria.surface !== null}>
          <summary>{tr('Filtres avancés')}</summary>
          <div>
            <label>{tr('Surface minimum ({unit})', { unit })}<input name="surface" type="number" min={0} inputMode="numeric" defaultValue={criteria.surface ?? ''} /></label>
            {FEATURES.map(({ code, label }) => <label className="hps-check" key={code}><input type="checkbox" name="equip" value={code} defaultChecked={criteria.features.includes(code)} /> {tr(label)}</label>)}
          </div>
        </details>
      </> : null}
      <button className="hw-btn gold" type="submit">{tr('Rechercher les biens')}</button>
    </form>
  );
}

export const STATUS: Record<string, string> = { ok: 'Votre alerte est enregistrée.', connue: 'Cette alerte existe déjà.', limite: 'Vous avez déjà envoyé plusieurs demandes. Réessayez dans une heure.', champs: 'Vérifiez vos coordonnées et votre accord.', erreur: 'Envoi impossible pour le moment. Réessayez ou appelez directement votre agent.' };

export function SearchView({ home, tenant, criteria, results, number, size, list, locale, site, card, alert, thumbs }: {
  home: string; tenant: string; criteria: Criteria; results: PublicResults; number: number; size: number; list: boolean; locale: AgentLocale; site: SiteSearch;
  card: (p: MicropageListing) => ReactNode; alert: string; thumbs: Map<string, string>;
}) {
  const { own, market, total, ownTotal, problem } = results;
  const link = (over: Record<string, string>) => {
    const query = new URLSearchParams([['view', 'properties'], ...writeCriteria(criteria)]);
    for (const [key, value] of Object.entries({ layout: list ? 'list' : '', ...over })) if (value) query.set(key, value);
    return `${home}?${query}`;
  };
  const pages = Math.ceil(total / size), lang = siteLang();
  const pins: SearchPin[] = [
    ...own.filter((p) => p.latitude !== null && p.longitude !== null).map((p) => ({ id: p.id, href: `${home}?view=detail&id=${encodeURIComponent(p.id)}`, title: p.address ?? (p.neighborhood || p.city), price: shortPrice(Number(p.price), locale.currency, lang), latitude: p.latitude!, longitude: p.longitude!, thumb: thumbs.get(p.id) ?? '' })),
    ...market.filter((l) => l.latitude !== null && l.longitude !== null).map((l) => ({ id: l.key, href: `${home}?view=detail&mls=${encodeURIComponent(l.key)}`, title: l.address ?? l.city, price: shortPrice(l.price, locale.currency, lang), latitude: l.latitude!, longitude: l.longitude!, thumb: l.photos[0]?.thumb ?? '' })),
  ];
  return (
    <section className="hw-wrap hw-section hw-listing">
      <SearchForm key={criteriaText(criteria)} home={home} criteria={criteria} currency={locale.currency} list={list} />
      <div className="hw-list-toolbar">
        <span role="status">{problem && site.only ? '' : tr(total > 1 ? '{n} biens trouvés' : '{n} bien trouvé', { n: total })}</span>
        <div>
          <a className="hw-view-btn" aria-current={!list} href={link({ layout: '', page: String(number) })}>{tr('Grille')}</a>
          <a className="hw-view-btn" aria-current={list} href={link({ layout: 'list', page: String(number) })}>{tr('Liste')}</a>
          {filterCount(criteria) ? <a className="hw-view-btn" href={`${home}?view=properties`}>{tr('Effacer les filtres')}</a> : null}
        </div>
      </div>
      {pricesReversed(criteria) ? <p role="alert">{tr('Le prix minimum dépasse le prix maximum.')}</p> : null}
      {problem ? <p role="status">{tr(PROBLEMS[problem][site.only ? 'without' : 'with'])}</p> : null}
      {pins.length ? <SearchMap pins={pins} open={tr('Afficher la carte')} failed={tr('La carte n’a pas pu se charger.')} /> : null}
      {total === 0 && problem && site.only ? null : total === 0 ? (
        <div className="hw-empty"><h3>{tr('Aucun bien ne correspond à votre recherche')}</h3><p>{tr('Modifiez ou effacez les filtres, ou contactez votre agent.')}</p></div>
      ) : (
        <>
          {own.length ? <>{site.idx ? <h2 className="hps-title">{tr('Les biens de votre agent ({n})', { n: ownTotal })}</h2> : null}<div className={`hw-results ${list ? 'list' : 'grid'}`}>{own.map((p) => card(p))}</div></> : null}
          {market.length && site.idx ? <>{site.only ? null : <h2 className="hps-title">{tr('Autres biens du MLS ({n})', { n: total - ownTotal })}</h2>}<div className={`hw-results ${list ? 'list' : 'grid'}`}>{market.map((l) => <MarketCard key={l.key} l={l} home={home} currency={locale.currency} config={site.idx!.config} />)}</div></> : null}
        </>
      )}
      {pages > 1 ? (
        <nav className="hw-center hw-more hps-pages" aria-label={tr('Pages de résultats')}>
          {number > 1 ? <a className="hw-btn outline" rel="prev" href={link({ page: String(number - 1) })}>{tr('Précédent')}</a> : null}
          <span>{tr('Page {n} sur {total}', { n: number, total: pages })}</span>
          {number < pages ? <a className="hw-btn outline" rel="next" href={link({ page: String(number + 1) })}>{tr('Suivant')}</a> : null}
        </nav>
      ) : null}
      {site.alerts ? <AlertForm tenant={tenant} criteria={criteria} status={alert} /> : null}
    </section>
  );
}

const price = (l: NormalizedListing, currency: string) => formatPrice(l.price, currency, siteLang()) + (l.transaction === 'Location' ? tr(' / mois') : '');
const facts = (l: NormalizedListing) => [l.bedrooms !== null ? `${l.bedrooms} ${tr('ch.')}` : '', l.baths !== null ? `${l.baths} ${tr('sdb')}` : '', l.squareFeet ? formatSurface(l.squareFeet, 'ft²', siteLang()) : '', tr(l.type)].filter(Boolean);

function MarketCard({ l, home, currency, config }: { l: NormalizedListing; home: string; currency: string; config: MlsConfig }) {
  const href = `${home}?view=detail&mls=${encodeURIComponent(l.key)}`, name = l.address ?? tr('Adresse non communiquée');
  return (
    <article className="hw-property">
      <div className="hw-property-image">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <a href={href} aria-label={tr('Voir {name}', { name })}>{l.photos[0] ? <img src={l.photos[0].thumb || l.photos[0].url} alt={name} loading="lazy" /> : <div className="hw-editorial" />}</a>
        <span className="hw-tag">{l.transaction === 'Location' ? tr('À louer') : tr('À vendre')}</span>
      </div>
      <div className="hw-property-body">
        <span className="hw-location">{l.city}</span>
        <h3><a href={href}>{name}</a></h3>
        <div className="hw-specs">{facts(l).map((fact) => <span key={fact}>{fact}</span>)}</div>
        <div className="hw-property-bottom"><strong>{price(l, currency)}</strong><a className="hw-text-link" href={href}>{tr('Détails')}</a></div>
        <ListedBy notice={marketNotice(l, config)} />
      </div>
    </article>
  );
}

export function MarketDetail({ l, tenant, currency, config, visits, contact, status, gallery }: { l: NormalizedListing; tenant: string; currency: string; config: MlsConfig; visits: boolean; contact: boolean; status: string; gallery: ReactNode }) {
  return (
    <section className="hw-section hw-wrap hw-detail">
      <div>
        {gallery}
        <div className="hw-detail-description">
          <span className="hw-eyebrow">{tr('À PROPOS DE CE BIEN')}</span>
          <h2>{tr('Découvrez la propriété')}</h2>
          <p>{l.description || tr('Description détaillée disponible sur demande auprès de votre agent.')}</p>
          <div className="hw-specs big">{[...facts(l), ...featureLabels(l.features).map((label) => tr(label)), ...(l.yearBuilt ? [tr('Construit en {year}', { year: l.yearBuilt })] : [])].map((fact) => <span key={fact}>{fact}</span>)}</div>
          <h3>{tr('Localisation')}</h3>
          <p>{[l.address, l.neighborhood, l.city, l.state, l.zip].filter(Boolean).join(', ')}</p>
          <ListedBy notice={marketNotice(l, config)} full />
        </div>
      </div>
      <aside className="hw-detail-side">
        <div className="hw-detail-box" id="demande">
          <span className="hw-eyebrow">{l.transaction === 'Location' ? tr('À LOUER') : tr('À VENDRE')}</span>
          <h2>{price(l, currency)}</h2>
          {status && Object.hasOwn(STATUS, status) ? <p role="status">{status === 'ok' ? tr('Votre demande a bien été envoyée. Votre agent vous répondra rapidement.') : tr(STATUS[status])}</p> : null}
          {contact ? (
            <form action={requestMlsVisit} className="hps-form">
              <input type="hidden" name="tenant" value={tenant} /><input type="hidden" name="key" value={l.key} />
              <Person />
              <label>{tr('Message')}<textarea name="message" required maxLength={1000} rows={3} defaultValue={visits ? tr('Je souhaite visiter ce bien.') : tr('Je souhaite en savoir plus sur ce bien.')} /></label>
              <Consent text={tr('J’accepte que mes coordonnées servent à traiter ma demande.')} />
              <button className="hw-btn gold">{visits ? tr('Demander une visite') : tr('Contacter mon agent')}</button>
            </form>
          ) : null}
        </div>
      </aside>
    </section>
  );
}

export const Person = () => <>
  <label>{tr('Prénom')}<input name="first" required maxLength={60} autoComplete="given-name" /></label>
  <label>{tr('Nom')}<input name="last" required maxLength={60} autoComplete="family-name" /></label>
  <label>{tr('Adresse e-mail')}<input name="email" type="email" required maxLength={160} autoComplete="email" /></label>
  <label>{tr('Téléphone (facultatif)')}<input name="phone" type="tel" maxLength={40} autoComplete="tel" /></label>
  <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1 }} />
</>;
export const Consent = ({ text }: { text: string }) => <label className="hps-check"><input type="checkbox" name="consent" value="on" required /> <span>{text}</span></label>;

function AlertForm({ tenant, criteria, status }: { tenant: string; criteria: Criteria; status: string }) {
  return (
    <details className="hps-alert" id="alerte" open={Boolean(status)}>
      <summary>{tr('Me prévenir des nouveaux biens')}</summary>
      {status && Object.hasOwn(STATUS, status) ? <p role="status">{tr(STATUS[status])}</p> : null}
      <p>{tr('Votre agent sera prévenu dès qu’un nouveau bien correspondra à la recherche ci-dessus.')}</p>
      <form action={createAlert} className="hps-form is-wide">
        <input type="hidden" name="tenant" value={tenant} /><input type="hidden" name="query" value={criteriaText({ ...criteria, sort: 'recents' })} />
        <Person />
        <Consent text={tr('J’accepte que mes coordonnées et ma recherche soient conservées pour recevoir ces alertes. Je peux les arrêter à tout moment auprès de mon agent.')} />
        <button className="hw-btn gold">{tr('Créer mon alerte')}</button>
      </form>
    </details>
  );
}
