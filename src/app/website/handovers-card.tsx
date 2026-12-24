'use client';

import { useState } from 'react';
import { Card } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { HANDOVER_CAPTION_MAX, HANDOVER_PHOTOS_MAX, HANDOVERS_MAX, type Handover } from '../../core/micropage';

const LONGEST = 2000;

/** Phone photos are often heavier than what the server accepts: shrink them before sending. */
async function shrink(file: File): Promise<File> {
  try {
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, LONGEST / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
    const paper = canvas.getContext('2d')!;
    paper.fillStyle = '#fff'; paper.fillRect(0, 0, canvas.width, canvas.height);
    paper.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.9));
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; } // the server says what is wrong with it
}

/** Albums of "Nos remises de clés". `change` receives the latest albums, because photos arrive one by one. */
export function HandoversCard({ albums, urls, busy, change, send }: {
  albums: Handover[]; urls: Record<string, string>; busy: boolean;
  change: (next: (albums: Handover[]) => Handover[]) => void;
  /** Uploads the files one after the other and reports each stored path. */
  send: (files: (() => Promise<File>)[], added: (path: string) => void, progress: (done: number) => void) => void;
}) {
  const [sending, setSending] = useState<{ id: string; done: number; total: number } | null>(null);
  const [notice, setNotice] = useState<{ id: string; text: string } | null>(null);
  const patch = (id: string, next: (album: Handover) => Handover) => change((all) => all.map((album) => (album.id === id ? next(album) : album)));
  const move = (index: number, step: number) => change((all) => { const next = [...all]; [next[index], next[index + step]] = [next[index + step], next[index]]; return next; });
  const add = (album: Handover, list: FileList | null) => {
    const files = [...(list ?? [])], room = HANDOVER_PHOTOS_MAX - album.photos.length, kept = files.slice(0, room);
    setNotice(files.length > room ? { id: album.id, text: `${HANDOVER_PHOTOS_MAX} photos au maximum par album : ${files.length - room} non ajoutée${files.length - room > 1 ? 's' : ''}.` } : null);
    if (!kept.length) return;
    setSending({ id: album.id, done: 0, total: kept.length });
    send(kept.map((file) => () => shrink(file)), (path) => patch(album.id, (now) => ({ ...now, photos: [...now.photos, path] })),
      (done) => setSending(done < kept.length ? { id: album.id, done, total: kept.length } : null));
  };
  return (
    <Card title="Nos remises de clés" sub="Un album par remise de clés. La première photo sert de couverture."
      action={albums.length < HANDOVERS_MAX ? <button type="button" className="btn small-btn" disabled={busy} onClick={() => change((all) => [{ id: crypto.randomUUID(), caption: '', photos: [], consent: false, hidden: false }, ...all])}><Ico name="plus" sm /> Nouvel album</button> : null}>
      {albums.length ? albums.map((album, index) => {
        const name = album.caption.trim() || `Album ${index + 1}`;
        const wait = sending?.id === album.id ? sending : null;
        return (
          <div className="mpe-quote mpe-album" key={album.id} role="group" aria-label={name}>
            <div className="form-field">
              <label htmlFor={`mpe-k${album.id}`}>Légende de l’album</label>
              <input id={`mpe-k${album.id}`} maxLength={HANDOVER_CAPTION_MAX} placeholder="Famille Martin - Columbus" value={album.caption} onChange={(event) => patch(album.id, (now) => ({ ...now, caption: event.target.value }))} />
            </div>
            {album.photos.length ? (
              <ul className="mpe-photos">
                {album.photos.map((path, i) => (
                  <li key={path}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {urls[path] ? <img src={urls[path]} alt={`Photo ${i + 1}`} /> : <span><Ico name="image" /></span>}
                    {i === 0 ? <strong>Couverture</strong> : <button type="button" className="btn small-btn" aria-label={`Choisir la photo ${i + 1} comme couverture`} onClick={() => patch(album.id, (now) => ({ ...now, photos: [path, ...now.photos.filter((item) => item !== path)] }))}>Couverture</button>}
                    <button type="button" className="icon-btn" aria-label={`Retirer la photo ${i + 1}`} onClick={() => patch(album.id, (now) => ({ ...now, photos: now.photos.filter((item) => item !== path) }))}><Ico name="trash" sm /></button>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="mpe-media">
              {album.photos.length < HANDOVER_PHOTOS_MAX ? <label className="btn small-btn"><Ico name="image" sm /> Choisir des photos<input type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" aria-label={`Photos de ${name}`} disabled={busy} onChange={(event) => { add(album, event.target.files); event.target.value = ''; }} /></label> : null}
              <small className="muted" role="status">{wait ? `Envoi de la photo ${wait.done + 1} sur ${wait.total}…` : notice?.id === album.id ? notice.text : `${album.photos.length} / ${HANDOVER_PHOTOS_MAX} photos`}</small>
            </div>
            <label className="mpe-agree small"><input type="checkbox" checked={album.consent} onChange={(event) => patch(album.id, (now) => ({ ...now, consent: event.target.checked }))} /> J’ai l’accord des personnes photographiées pour publier leurs photos et leur nom.</label>
            <div className="inline">
              <label className="inline small"><input type="checkbox" checked={!album.hidden} onChange={(event) => patch(album.id, (now) => ({ ...now, hidden: !event.target.checked }))} /> Visible</label>
              <button type="button" className="icon-btn" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Monter ${name}`}><span className="flip"><Ico name="down" sm /></span></button>
              <button type="button" className="icon-btn" disabled={index === albums.length - 1} onClick={() => move(index, 1)} aria-label={`Descendre ${name}`}><Ico name="down" sm /></button>
              <button type="button" className="btn small-btn" disabled={busy} onClick={() => change((all) => all.filter((item) => item.id !== album.id))}><Ico name="trash" sm /> Supprimer l’album</button>
            </div>
          </div>
        );
      }) : <p className="muted">Aucun album. La section reste masquée sur votre page.</p>}
      {albums.length ? <p className="tiny muted">Un album retiré disparaît du site, et ses photos sont effacées, à la prochaine publication.</p> : null}
    </Card>
  );
}
