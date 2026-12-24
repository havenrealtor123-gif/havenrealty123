'use client';

/* eslint-disable @next/next/no-img-element */

import { useState } from 'react';
import { Ico } from '../../lib/ui/icons';
import { Modal } from '../../components/modal';
import { PropertyPhoto } from '../../components/property-photo';
import { PropertyThumb } from '../../components/property-thumb';

/**
 * Property gallery: a main visual with up to two side visuals, all clickable, and
 * a pop-up that goes through them (buttons or arrow keys). With no uploaded
 * photo, the themed illustration is shown instead.
 */
export function PropertyGallery({ id, address, photos }: { id: string; address: string; photos: string[] }) {
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);

  const hasPhotos = photos.length > 0;
  const count = hasPhotos ? photos.length : 1;
  const openAt = (i: number) => {
    setIdx(i);
    setOpen(true);
  };
  const go = (delta: number) => setIdx((i) => (i + delta + count) % count);

  return (
    <>
      <div className={`gallery ${photos.length > 1 ? '' : 'single'}`}>
        <PropertyPhoto id={id}>
          <button type="button" className="house" aria-label="Ouvrir le visuel principal" onClick={() => openAt(0)}>
            {hasPhotos ? <img src={photos[0]} alt={address} /> : <PropertyThumb id={id} address={address} />}
          </button>
        </PropertyPhoto>
        {photos.length > 1 ? (
          <div className={`gallery-side ${photos.length === 2 ? 'one' : ''}`}>
            {photos.slice(1, 3).map((url, i) => (
              <button type="button" key={url} className="house" aria-label={`Ouvrir le visuel ${i + 2}`} onClick={() => openAt(i + 1)}>
                <img src={url} alt="" />
                {i === 1 && photos.length > 3 ? <span className="gallery-more">+{photos.length - 3}</span> : null}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="gallery-foot">
        <span className="small muted">{hasPhotos ? `${photos.length} photo(s)` : 'Illustration : ce bien n’a pas encore de photo'}</span>
        <button type="button" className="btn ghost" onClick={() => openAt(0)}>
          <Ico name="image" />
          Voir la galerie
        </button>
      </div>

      {open ? (
        <Modal title={address} onClose={() => setOpen(false)} wide>
          <div
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') go(-1);
              if (e.key === 'ArrowRight') go(1);
            }}
          >
            <div className="house gallery-slide" key={idx}>
              {hasPhotos ? <img src={photos[idx]} alt={`${address}, photo ${idx + 1}`} /> : <PropertyThumb id={id} address={address} />}
            </div>
            <div className="gallery-nav">
              <button type="button" className="btn" onClick={() => go(-1)} disabled={count < 2}>
                <Ico name="left" />
                Précédent
              </button>
              <span className="small muted" role="status">
                {idx + 1} / {count}
              </span>
              <button type="button" className="btn" onClick={() => go(1)} disabled={count < 2}>
                Suivant
                <Ico name="chevron" />
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
