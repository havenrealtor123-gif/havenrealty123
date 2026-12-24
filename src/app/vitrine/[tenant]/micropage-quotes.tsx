'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { translator, type Lang } from '../../../core/i18n';
import { Icon } from './micropage-gallery';

/** Testimonials, one at a time. They move on by themselves, never while the visitor reads, touches or has paused them. */
export function MicropageQuotes({ quotes, lang }: { quotes: { length: number; body: ReactNode }[]; lang: Lang }) {
  const tr = translator(lang);
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  const [{ now, before, way }, setSlide] = useState({ now: 0, before: -1, way: 1 });
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false); // pointer over, or keyboard focus inside
  const [seen, setSeen] = useState(false);
  const total = quotes.length;
  const show = (to: number, direction: number) => setSlide((slide) => (to === slide.now ? slide : { now: to, before: slide.now, way: direction }));
  const step = (direction: number) => show((now + direction + total) % total, direction);
  const running = seen && !paused && !held;

  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: 0.4 });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!running) return;
    // Long testimonials stay longer.
    const timer = setTimeout(() => setSlide((slide) => ({ now: (slide.now + 1) % total, before: slide.now, way: 1 })), Math.min(14000, Math.max(5000, 2500 + quotes[now].length * 45)));
    return () => clearTimeout(timer);
  }, [running, now, total, quotes]);

  return (
    <div className="mp-quotes is-slides" ref={box} role="group" aria-roledescription="carousel" aria-label={tr('Avis clients')}
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHeld(true); }} onPointerLeave={(event) => { if (event.pointerType === 'mouse') setHeld(false); }}
      onFocus={(event) => { if (event.target.matches(':focus-visible')) setHeld(true); }} onBlur={() => setHeld(false)}>
      <noscript><style>{'.mp-quotes.is-slides .mp-quotes-view>*{grid-area:auto;visibility:visible}.mp-quotes-nav{display:none!important}'}</style></noscript>
      <div className="mp-quotes-view" aria-live={running ? 'off' : 'polite'} style={{ '--way': way } as CSSProperties}
        onPointerDown={(event) => { from.current = event.pointerType === 'mouse' ? null : { x: event.clientX, y: event.clientY }; }}
        onPointerCancel={() => { from.current = null; }}
        onPointerUp={(event) => {
          if (!from.current) return;
          const [x, y] = [event.clientX - from.current.x, event.clientY - from.current.y];
          from.current = null;
          if (Math.abs(x) > 40 && Math.abs(x) > Math.abs(y)) step(x < 0 ? 1 : -1);
        }}>
        {quotes.map((quote, index) => (
          <div key={index} className={index === now ? (before < 0 ? 'is-now' : 'is-now is-in') : index === before ? 'is-out' : undefined}
            role="group" aria-roledescription="slide" aria-label={tr('Avis {i} sur {n}', { i: index + 1, n: total })} inert={index !== now}>{quote.body}</div>
        ))}
      </div>
      <div className="mp-quotes-nav">
        <button type="button" aria-label={tr('Avis précédent')} onClick={() => step(-1)}><Icon d="M15 5l-7 7 7 7" /></button>
        {total > 6 ? <span>{now + 1} / {total}</span> : <div>{quotes.map((_, index) => (
          <button type="button" className="mp-dot" key={index} aria-label={tr('Afficher l’avis {i}', { i: index + 1 })} aria-current={index === now ? 'true' : undefined} onClick={() => show(index, index > now ? 1 : -1)} />
        ))}</div>}
        <button type="button" aria-label={tr('Avis suivant')} onClick={() => step(1)}><Icon d="M9 5l7 7-7 7" /></button>
        <button type="button" className="mp-pause" aria-label={paused ? tr('Reprendre le défilement') : tr('Arrêter le défilement')} onClick={() => setPaused(!paused)}><Icon d={paused ? 'M8 5l11 7-11 7z' : 'M9 5v14M15 5v14'} /></button>
      </div>
    </div>
  );
}
