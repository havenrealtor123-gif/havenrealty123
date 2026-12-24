'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { translator, type Lang } from '../../../core/i18n';

type View = { scale: number; x: number; y: number };
type Point = { x: number; y: number };
const FIT: View = { scale: 1, x: 0, y: 0 };
const MAX = 4;

export const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;

/** Photos of a listing. The large one opens full screen, unless it is only a placeholder. */
export function MicropageGallery({ photos, title, lang, zoom }: { photos: string[]; title: string; lang: Lang; zoom: boolean }) {
  const tr = translator(lang);
  const [current, setCurrent] = useState(0);
  const [open, setOpen] = useState(false);
  const alt = photos.length > 1 ? tr('{title}, photo {i} sur {n}', { title, i: current + 1, n: photos.length }) : title;
  // eslint-disable-next-line @next/next/no-img-element
  const main = <img src={photos[current]} alt={alt} />;
  return (
    <>
      <div className="mp-shots">
        {zoom ? (
          <button type="button" className="mp-enlarge" aria-haspopup="dialog" onClick={() => setOpen(true)}>
            {main}<span className="mp-sr">{tr('Agrandir la photo')}</span>
            <i><Icon d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" /></i>
          </button>
        ) : <div>{main}</div>}
        {photos.length > 1 ? photos.map((photo, index) => (
          <button type="button" key={photo} aria-label={tr('Afficher la photo {i}', { i: index + 1 })} aria-pressed={index === current} onClick={() => setCurrent(index)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt="" loading="lazy" />
          </button>
        )) : null}
      </div>
      {open ? <Viewer photos={photos} current={current} alt={alt} lang={lang} onSelect={setCurrent} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

export function Viewer({ photos, current, alt, caption, lang, onSelect, onClose }: {
  photos: string[]; current: number; alt: string; caption?: string; lang: Lang; onSelect: (index: number) => void; onClose: () => void;
}) {
  const tr = translator(lang);
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const live = useRef<View>(FIT);
  const fingers = useRef(new Map<number, Point>());
  const start = useRef<Point>({ x: 0, y: 0 });
  const moved = useRef(false);
  const lastTap = useRef({ time: 0, x: 0, y: 0 });
  const [view, setView] = useState<View>(FIT);
  const [moving, setMoving] = useState(false);
  const many = photos.length > 1;

  const show = (next: View) => { live.current = next; setView(next); };
  /** Never lets the photo leave the screen; at its smallest it is centred. */
  const place = (next: View) => {
    const box = stage.current, photo = image.current;
    const scale = Math.min(MAX, next.scale);
    if (!box || !photo || scale <= 1.01) return show(FIT);
    const limit = (value: number, size: number, room: number) => { const most = Math.max(0, (size * scale - room) / 2); return Math.min(most, Math.max(-most, value)); };
    show({ scale, x: limit(next.x, photo.offsetWidth, box.clientWidth), y: limit(next.y, photo.offsetHeight, box.clientHeight) });
  };
  /** Position measured from the centre of the screen, like the photo's own offset. */
  const fromCentre = (point: Point): Point => {
    const box = stage.current!.getBoundingClientRect();
    return { x: point.x - box.left - box.width / 2, y: point.y - box.top - box.height / 2 };
  };
  /** Zooms while keeping what is under `from` in place (moved to `to` for a pinch). */
  const zoomAt = (factor: number, from: Point = { x: 0, y: 0 }, to: Point = from) => {
    const { scale, x, y } = live.current;
    const next = Math.min(MAX, Math.max(1, scale * factor)), ratio = next / scale;
    place({ scale: next, x: to.x - (from.x - x) * ratio, y: to.y - (from.y - y) * ratio });
  };
  const go = (step: number) => { if (many) { show(FIT); onSelect((current + step + photos.length) % photos.length); } };

  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  // React registers wheel listeners as passive: the page zoom of a trackpad pinch could not be cancelled.
  const wheel = useRef<(event: WheelEvent) => void>(() => {});
  useEffect(() => {
    wheel.current = (event) => { event.preventDefault(); zoomAt(Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.002)), fromCentre({ x: event.clientX, y: event.clientY })); };
  });
  useEffect(() => {
    const box = stage.current!;
    const onWheel = (event: WheelEvent) => wheel.current(event);
    const onResize = () => { live.current = FIT; setView(FIT); };
    box.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', onResize);
    return () => { box.removeEventListener('wheel', onWheel); window.removeEventListener('resize', onResize); };
  }, []);

  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.current.size === 1) { start.current = { x: event.clientX, y: event.clientY }; moved.current = false; } else moved.current = true;
    setMoving(true);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const before = fingers.current.get(event.pointerId);
    if (!before) return;
    const now = { x: event.clientX, y: event.clientY };
    const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1];
    fingers.current.set(event.pointerId, now);
    if (other) {
      const middle = (a: Point) => fromCentre({ x: (a.x + other.x) / 2, y: (a.y + other.y) / 2 });
      const gap = (a: Point) => Math.max(1, Math.hypot(a.x - other.x, a.y - other.y));
      return zoomAt(gap(now) / gap(before), middle(before), middle(now));
    }
    if (Math.hypot(now.x - start.current.x, now.y - start.current.y) > 8) moved.current = true;
    const { scale, x, y } = live.current;
    if (scale > 1) place({ scale, x: x + now.x - before.x, y: y + now.y - before.y });
    else if (many && moved.current) show({ scale: 1, x: x + now.x - before.x, y: 0 });
  };
  const up = (event: PointerEvent<HTMLDivElement>) => {
    if (!fingers.current.delete(event.pointerId)) return;
    if (fingers.current.size) return;
    setMoving(false);
    if (live.current.scale > 1) return;
    const swipe = live.current.x;
    show(FIT);
    if (event.type === 'pointerup' && Math.abs(swipe) > 50 && Math.abs(swipe) > Math.abs(event.clientY - start.current.y)) go(swipe < 0 ? 1 : -1);
  };
  // Handled on click, not on pointerup: closing earlier would send the tap to the page underneath.
  const tap = (event: MouseEvent<HTMLDivElement>) => {
    if (moved.current) return;
    const box = image.current!.getBoundingClientRect(), { clientX: x, clientY: y } = event;
    if (x < box.left || x > box.right || y < box.top || y > box.bottom) return dialog.current?.close();
    const last = lastTap.current, twice = event.timeStamp - last.time < 350 && Math.hypot(x - last.x, y - last.y) < 30;
    lastTap.current = { time: twice ? 0 : event.timeStamp, x, y };
    if (twice) { if (live.current.scale > 1) show(FIT); else zoomAt(2.5, fromCentre({ x, y })); }
  };
  const key = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { scale, x, y } = live.current;
    const arrow = ({ ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, number[]>)[event.key];
    if (arrow && scale > 1) place({ scale, x: x + arrow[0] * 80, y: y + arrow[1] * 80 });
    else if (arrow?.[0]) go(-arrow[0]);
    else if (event.key === '+' || event.key === '=') zoomAt(1.5);
    else if (event.key === '-') zoomAt(1 / 1.5);
    else if (event.key === '0') show(FIT);
    else return;
    event.preventDefault();
  };

  return (
    <dialog ref={dialog} className="mp-view" aria-label={alt} onClose={onClose} onKeyDown={key}>
      <div ref={stage} className="mp-view-stage" data-moving={moving || undefined} data-zoomed={view.scale > 1 || undefined}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={tap}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={photos[current]} ref={image} src={photos[current]} alt={alt} draggable={false}
          onLoad={({ currentTarget: photo }) => { if (photo.naturalHeight) photo.style.setProperty('--ratio', String(photo.naturalWidth / photo.naturalHeight)); }}
          style={{ transform: `translate(${view.x}px,${view.y}px) scale(${view.scale})` }} />
      </div>
      <div className="mp-view-tools">
        {many ? <span className="mp-view-count" aria-live="polite">{current + 1} / {photos.length}</span> : null}
        <button type="button" aria-label={tr('Dézoomer')} aria-disabled={view.scale <= 1} onClick={() => zoomAt(1 / 1.5)}><Icon d="M5 12h14" /></button>
        <button type="button" aria-label={tr('Zoomer')} aria-disabled={view.scale >= MAX} onClick={() => zoomAt(1.5)}><Icon d="M5 12h14M12 5v14" /></button>
        <button type="button" aria-label={tr('Fermer')} onClick={() => dialog.current?.close()}><Icon d="M6 6l12 12M18 6L6 18" /></button>
      </div>
      {caption ? <p className="mp-view-caption">{caption}</p> : null}
      {many ? <>
        <button type="button" className="mp-view-prev" aria-label={tr('Image précédente')} onClick={() => go(-1)}><Icon d="M15 5l-7 7 7 7" /></button>
        <button type="button" className="mp-view-next" aria-label={tr('Image suivante')} onClick={() => go(1)}><Icon d="M9 5l7 7-7 7" /></button>
      </> : null}
    </dialog>
  );
}
