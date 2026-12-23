'use client';

import { useEffect, useRef, useState } from 'react';
import { translator, type Lang } from '../../../core/i18n';
import { submitContact } from './actions';

// Visitor-side interactivity for the storefront. Visitors are anonymous, so
// favorites live in the browser (localStorage, keyed per tenant) exactly like
// the prototype. Everything here is progressive enhancement over the server-
// rendered markup: with JS off the pages still read, only these extras go quiet.

const favKey = (tenant: string) => 'haven-website-favorites:' + tenant;
const EVT = 'haven-fav-change';

function readFavs(tenant: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(favKey(tenant)) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}
function writeFavs(tenant: string, set: Set<string>) {
  try {
    localStorage.setItem(favKey(tenant), JSON.stringify([...set]));
  } catch {
    /* storage unavailable — favorites just won't persist */
  }
}

const HEART = (
  <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20.8 8.6c0 4.2-8.8 10-8.8 10S3.2 12.8 3.2 8.6a4.8 4.8 0 0 1 8.8-2.5 4.8 4.8 0 0 1 8.8 2.5z" />
  </svg>
);

/** Heart toggle on a property card (variant "card") or in the detail side box ("detail"). */
export function FavoriteButton({ tenant, id, lang, variant = 'card' }: { tenant: string; id: string; lang: Lang; variant?: 'card' | 'detail' }) {
  const tr = translator(lang);
  const [fav, setFav] = useState(false);
  useEffect(() => {
    const sync = () => setFav(readFavs(tenant).has(id));
    sync();
    window.addEventListener(EVT, sync);
    return () => window.removeEventListener(EVT, sync);
  }, [tenant, id]);

  const toggle = () => {
    const set = readFavs(tenant);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    writeFavs(tenant, set);
    setFav(set.has(id));
    window.dispatchEvent(new Event(EVT));
  };

  if (variant === 'detail') {
    return (
      <button type="button" className="hw-btn outline" aria-pressed={fav} onClick={toggle}>
        {HEART} {fav ? tr('Retirer des favoris') : tr('Ajouter aux favoris')}
      </button>
    );
  }
  return (
    <button
      type="button"
      className={'hw-heart' + (fav ? ' selected' : '')}
      aria-pressed={fav}
      aria-label={fav ? tr('Retirer des favoris') : tr('Ajouter aux favoris')}
      onClick={toggle}
    >
      {HEART}
    </button>
  );
}

/** Live count of favourites, shown in the header. */
export function FavCount({ tenant }: { tenant: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const sync = () => setN(readFavs(tenant).size);
    sync();
    window.addEventListener(EVT, sync);
    return () => window.removeEventListener(EVT, sync);
  }, [tenant]);
  return <span data-fav-count>{n}</span>;
}

/**
 * Wraps the full catalogue of cards on the "Mes favoris" view and reveals only
 * the ones the visitor saved. Cards start hidden (via useLayoutEffect, before
 * paint) so the page never flashes the whole catalogue.
 */
export function FavoritesGrid({ tenant, lang, children }: { tenant: string; lang: Lang; children: React.ReactNode }) {
  const tr = translator(lang);
  const ref = useRef<HTMLDivElement>(null);
  const [empty, setEmpty] = useState(false);

  useEffect(() => {
    const apply = () => {
      const root = ref.current;
      if (!root) return;
      const favs = readFavs(tenant);
      let shown = 0;
      root.querySelectorAll<HTMLElement>('[data-fav-id]').forEach((el) => {
        const on = favs.has(el.getAttribute('data-fav-id') ?? '');
        el.style.display = on ? '' : 'none';
        if (on) shown += 1;
      });
      setEmpty(shown === 0);
    };
    apply();
    window.addEventListener(EVT, apply);
    return () => window.removeEventListener(EVT, apply);
  }, [tenant]);

  return (
    <>
      <div ref={ref} className="hw-results grid">
        {children}
      </div>
      {empty ? (
        <div className="hw-empty">
          <h3>{tr('Aucun favori pour le moment')}</h3>
          <p>{tr('Cliquez sur le cœur d’une annonce pour la retrouver ici, sur ce navigateur.')}</p>
        </div>
      ) : null}
    </>
  );
}

/** Interactive photo gallery on a property detail page (prev/next + thumbnails). */
export function Gallery({ photos, alt, lang }: { photos: string[]; alt: string; lang: Lang }) {
  const tr = translator(lang);
  const [i, setI] = useState(0);
  const n = photos.length;
  const go = (d: number) => setI((prev) => (prev + d + n) % n);
  return (
    <>
      <div className="hw-gallery">
        <div className="hw-gallery-main">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photos[i]} alt={alt} />
        </div>
        {n > 1 ? (
          <>
            <button type="button" className="hw-gallery-prev" onClick={() => go(-1)} aria-label={tr('Image précédente')}>
              ‹
            </button>
            <button type="button" className="hw-gallery-next" onClick={() => go(1)} aria-label={tr('Image suivante')}>
              ›
            </button>
            <span id="hw-gallery-count">
              {i + 1} / {n}
            </span>
          </>
        ) : null}
      </div>
      {n > 1 ? (
        <div className="hw-thumbs">
          {photos.map((url, k) => (
            <button key={k} type="button" aria-label={`Image ${k + 1}`} aria-pressed={k === i} onClick={() => setI(k)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" />
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}

/** Toggles the mobile navigation menu (header hamburger). */
export function MenuToggle({ lang }: { lang: Lang }) {
  const tr = translator(lang);
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      className="hw-menu"
      aria-label={tr('Ouvrir le menu')}
      aria-expanded={open}
      onClick={() => {
        const nav = document.querySelector('.hw-nav');
        const next = !open;
        setOpen(next);
        nav?.classList.toggle('open', next);
      }}
    >
      <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 6h16M4 12h16M4 18h16" />
      </svg>
    </button>
  );
}

type OverlayProperty = { id: string; address: string; city: string };
type OverlayArticle = { k: string; t: string; body: string[] };

/**
 * Shared contact/article overlays for every public storefront theme.  The
 * Server-rendered links keep working without JavaScript; once hydrated, local
 * contact/article destinations (including customized navigation) open a popup.
 * Studio selection and modified clicks retain their own behavior.
 */
export function StorefrontOverlays({
  tenant,
  properties,
  contact,
  visits,
  sellers,
  articles,
  lang,
}: {
  tenant: string;
  properties: OverlayProperty[];
  contact: boolean;
  visits: boolean;
  sellers: boolean;
  articles: OverlayArticle[];
  lang: Lang;
}) {
  const tr = translator(lang);
  const [modal, setModal] = useState<{ type: 'contact' | 'article'; property?: string; post?: number } | null>(null);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!target || target.hasAttribute('download') || (target.target && target.target !== '_self')) return;
      const url = new URL(target.href, location.href);
      if (url.origin !== location.origin || url.pathname !== `/vitrine/${tenant}`) return;
      const view = url.searchParams.get('view');
      // Resolve the destination, including links generated by the Studio menu.
      if (view === 'contact' && contact) {
        const property = properties.find((item) => item.id === url.searchParams.get('bien'))?.id;
        setModal({ type: 'contact', property });
      } else if (view === 'article') {
        const post = Number(url.searchParams.get('post'));
        if (!Number.isInteger(post) || !articles[post]) return;
        setModal({ type: 'article', post });
      } else return;
      event.preventDefault();
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [tenant, contact, properties, articles]);

  useEffect(() => {
    if (!modal) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setModal(null);
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [modal]);

  if (!modal) return null;
  const article = modal.type === 'article' ? articles[modal.post ?? 0] : null;
  const kinds = ['Contact', ...(visits ? ['Visite'] : []), ...(sellers ? ['Vente / estimation'] : [])];

  return (
    <div className="hw-overlay" role="presentation" onClick={() => setModal(null)}>
      <section className="hw-overlay-dialog" role="dialog" aria-modal="true" aria-label={article ? article.t : 'Contact'} onClick={(event) => event.stopPropagation()}>
        <button type="button" className="hw-overlay-close" aria-label={tr('Fermer')} onClick={() => setModal(null)}>×</button>
        {article ? (
          <>
            <span className="hw-eyebrow">{article.k}</span>
            <h2>{article.t}</h2>
            {article.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            {contact ? <button type="button" className="hw-btn gold" onClick={() => setModal({ type: 'contact', property: undefined })}>{tr('Parler à un agent')} <span aria-hidden="true">↗</span></button> : null}
          </>
        ) : (
          <>
            <span className="hw-eyebrow">{tr('CONTACT')}</span>
            <h2>{tr('Parlons de votre projet')}</h2>
            <form action={submitContact} className="hw-overlay-form">
              <input type="hidden" name="tenant" value={tenant} />
              <input type="hidden" name="property" value={modal.property ?? ''} />
              <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hw-trap" />
              <label>{tr('Nom')}<input name="name" required autoComplete="name" /></label>
              <label>{tr('E-mail')}<input name="email" type="email" required autoComplete="email" /></label>
              <label>{tr('Téléphone (facultatif)')}<input name="phone" autoComplete="tel" /></label>
              <label>{tr('Motif')}<select name="kind" defaultValue={modal.property && visits ? 'Visite' : 'Contact'}>{kinds.map((kind) => <option key={kind} value={kind}>{tr(kind)}</option>)}</select></label>
              <label>{tr('Message')}<textarea name="message" required rows={4} maxLength={2000} defaultValue={modal.property ? tr('Je souhaite en savoir plus sur ce bien.') : ''} /></label>
              <button type="submit" className="hw-btn gold">{tr('Envoyer ma demande')} <span aria-hidden="true">↗</span></button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
