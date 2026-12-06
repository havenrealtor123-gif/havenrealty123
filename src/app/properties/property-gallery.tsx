'use client';

/* eslint-disable @next/next/no-img-element */

import { useState } from 'react';
import { Ico } from '../../lib/ui/icons';
import { PropertyThumb } from '../../components/property-thumb';

/**
 * Property gallery with a "Voir la galerie" lightbox, reproducing the prototype's
 * `propDetail()` gallery + `gallery()` modal: a main visual with up to two side
 * visuals, all clickable, and a modal that cycles through them (Précédent /
 * Suivant). With no uploaded photo, the themed illustration is shown instead.
 */
export function PropertyGallery({ id, address, photos }: { id: string; address: string; photos: string[] }) {
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);

  const hasPhotos = photos.length > 0;
  const count = hasPhotos ? photos.length : 1;

  const openAt = (i: number) => {
    setIdx(((i % count) + count) % count);
    setOpen(true);
  };
  const go = (delta: number) => setIdx((i) => (i + delta + count) % count);

  const slide = hasPhotos ? <img src={photos[idx]} alt={address} /> : <PropertyThumb id={id} address={address} />;

  return (
    <>
      <div className="gallery">
        <button
          className="house"
          style={{ border: 0, padding: 0, cursor: 'zoom-in' }}
          aria-label="Ouvrir le visuel principal"
          onClick={() => openAt(0)}
        >
          {hasPhotos ? <img src={photos[0]} alt={address} /> : <PropertyThumb id={id} address={address} />}
        </button>
        {photos.length > 1 ? (
          <div className="gallery-side">
            {photos.slice(1, 3).map((url, i) => (
              <button
                key={url}
                className="house"
                style={{ border: 0, padding: 0, cursor: 'zoom-in' }}
                aria-label={`Ouvrir le visuel ${i + 2}`}
                onClick={() => openAt(i + 1)}
              >
                <img src={url} alt={address} />
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="inline" style={{ justifyContent: 'space-between', marginTop: 12 }}>
        <span className="small muted">{hasPhotos ? 'Photos importées' : 'Visuels illustratifs de démonstration'}</span>
        <button type="button" className="btn ghost" onClick={() => openAt(0)}>
          <Ico name="image" />
          Voir la galerie
        </button>
      </div>

      {open ? (
        <div className="modal-back" role="dialog" aria-modal="true" onClick={() => setOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>{address}</h2>
              <button type="button" className="icon-btn" aria-label="Fermer" onClick={() => setOpen(false)}>
                <Ico name="x" />
              </button>
            </div>
            <div className="house">{slide}</div>
            <div className="inline" style={{ justifyContent: 'space-between', marginTop: 12 }}>
              <button type="button" className="btn" onClick={() => go(-1)} disabled={count < 2}>
                <Ico name="left" />
                Précédent
              </button>
              <span className="small muted">
                {idx + 1} / {count}
              </span>
              <button type="button" className="btn" onClick={() => go(1)} disabled={count < 2}>
                Suivant
                <Ico name="chevron" />
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
