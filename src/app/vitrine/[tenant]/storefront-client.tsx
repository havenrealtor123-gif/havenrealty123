'use client';

import { useEffect, useRef, useState } from 'react';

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
export function FavoriteButton({ tenant, id, variant = 'card' }: { tenant: string; id: string; variant?: 'card' | 'detail' }) {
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
        {HEART} {fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
      </button>
    );
  }
  return (
    <button
      type="button"
      className={'hw-heart' + (fav ? ' selected' : '')}
      aria-pressed={fav}
      aria-label={fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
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
export function FavoritesGrid({ tenant, children }: { tenant: string; children: React.ReactNode }) {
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
          <h3>Aucun favori pour le moment</h3>
          <p>Cliquez sur le cœur d’une annonce pour la retrouver ici, sur ce navigateur.</p>
        </div>
      ) : null}
    </>
  );
}

/** Interactive photo gallery on a property detail page (prev/next + thumbnails). */
export function Gallery({ photos, alt }: { photos: string[]; alt: string }) {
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
            <button type="button" className="hw-gallery-prev" onClick={() => go(-1)} aria-label="Image précédente">
              ‹
            </button>
            <button type="button" className="hw-gallery-next" onClick={() => go(1)} aria-label="Image suivante">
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
export function MenuToggle() {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      className="hw-menu"
      aria-label="Ouvrir le menu"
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
