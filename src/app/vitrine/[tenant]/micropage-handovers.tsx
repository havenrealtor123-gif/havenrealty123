'use client';

import { useEffect, useRef, useState } from 'react';
import { translator, type Lang } from '../../../core/i18n';
import { Icon, Viewer } from './micropage-gallery';

export type Album = { id: string; caption: string; cover: string; photos: string[] };

/** "Nos remises de clés": albums side by side; one opens full screen, with the zoom of the listing photos. */
export function MicropageHandovers({ albums, lang }: { albums: Album[]; lang: Lang }) {
  const tr = translator(lang);
  const track = useRef<HTMLDivElement>(null);
  const [ends, setEnds] = useState({ start: true, end: true });
  const [open, setOpen] = useState<{ album: Album; photo: number } | null>(null);
  useEffect(() => {
    const row = track.current!;
    const look = () => setEnds({ start: row.scrollLeft < 4, end: row.scrollLeft + row.clientWidth > row.scrollWidth - 4 });
    const seen = new ResizeObserver(look);
    seen.observe(row);
    row.addEventListener('scroll', look, { passive: true });
    return () => { seen.disconnect(); row.removeEventListener('scroll', look); };
  }, [albums]);
  const slide = (way: number) => {
    const row = track.current!, step = (row.children[0] as HTMLElement).offsetWidth + 14;
    row.scrollBy({ left: way * Math.max(step, Math.floor(row.clientWidth / step) * step), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  };
  const still = ends.start && ends.end; // everything fits
  return (
    <section className="mp-keys">
      <div className="mp-keys-head">
        <h2>{tr('Nos remises de clés')}</h2>
        {still ? null : <div>
          <button type="button" aria-label={tr('Albums précédents')} aria-disabled={ends.start} onClick={() => slide(-1)}><Icon d="M15 5l-7 7 7 7" /></button>
          <button type="button" aria-label={tr('Albums suivants')} aria-disabled={ends.end} onClick={() => slide(1)}><Icon d="M9 5l7 7-7 7" /></button>
        </div>}
      </div>
      <div className="mp-keys-row" ref={track} role="list">
        {albums.map((album) => (
          <div role="listitem" key={album.id}>
            <button type="button" className="mp-key" aria-haspopup="dialog" onClick={() => setOpen({ album, photo: 0 })}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <span className="mp-key-pic"><img src={album.cover} alt="" loading="lazy" />
                {album.photos.length > 1 ? <i><Icon d="M8 4h12v12H8zM4 8v12h12" />{album.photos.length}<span className="mp-sr"> {tr('photos')}</span></i> : null}
              </span>
              <span className="mp-key-name">{album.caption}</span>
            </button>
          </div>
        ))}
      </div>
      {open ? <Viewer photos={open.album.photos} current={open.photo} caption={open.album.caption} lang={lang} onSelect={(photo) => setOpen({ ...open, photo })} onClose={() => setOpen(null)}
        alt={open.album.photos.length > 1 ? tr('{title}, photo {i} sur {n}', { title: open.album.caption, i: open.photo + 1, n: open.album.photos.length }) : open.album.caption} /> : null}
    </section>
  );
}
