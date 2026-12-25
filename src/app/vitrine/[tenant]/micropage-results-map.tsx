'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { areaCircle, MAP_STYLE } from '../../../components/location-map';
import { translator, type Lang } from '../../../core/i18n';
import { simplify, writeZone, type Point } from '../../../core/listing-search';

/** What the map receives: never an address, and in "secteur" mode only the rounded centre of the area. */
export type MapItem = { id: string; href: string; title: string; place: string; price: string; pin: string; thumb: string; latitude: number; longitude: number; area: boolean };

const Pen = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.500L16.500 4a2.100 2.100 0 013 3L8.500 18.500 4 20zM14.500 6l3 3" /></svg>;

const NEAR = 46; // pixels under which two pins would overlap

export function MicropageResultsMap({ lang, items, zone, total }: { lang: Lang; items: MapItem[]; zone: Point[]; total: number }) {
  const tr = translator(lang);
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false); // phones and tablets: list or map
  const [failed, setFailed] = useState(false);
  const router = useRouter();
  const shownMap = useRef<import('maplibre-gl').Map | null>(null);
  const [ready, setReady] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [small, setSmall] = useState(false);
  const [trace, setTrace] = useState<Point[]>([]); // pixels, while the pointer is down
  const [waiting, startTransition] = useTransition();

  // The zone goes in the address like every other criterion, and the server does the filtering.
  const apply = (next: Point[]) => {
    const query = new URLSearchParams(window.location.search);
    // The zone replaces the chosen area: both say where.
    for (const key of ['zone', 'page', ...(next.length ? ['secteur'] : [])]) query.delete(key);
    if (next.length) query.set('zone', writeZone(next));
    setDrawing(false); setSmall(false);
    startTransition(() => router.push(`${window.location.pathname}?${query}`, { scroll: false }));
  };
  const at = (event: React.PointerEvent<SVGSVGElement>): Point => {
    const { left, top } = event.currentTarget.getBoundingClientRect();
    return [event.clientX - left, event.clientY - top];
  };
  const finish = () => {
    const outline = simplify(trace);
    setTrace([]);
    const [xs, ys] = [outline.map(([x]) => x), outline.map(([, y]) => y)];
    const view = shownMap.current;
    if (!view) return;
    if (outline.length < 3 || Math.max(...xs) - Math.min(...xs) < 16 || Math.max(...ys) - Math.min(...ys) < 16) { setSmall(true); return; }
    // Zoomed far out, the map repeats the world: bring the outline back to the real one.
    const world = Math.round(view.getCenter().lng / 360) * 360;
    apply(outline.map((point): Point => { const { lat, lng } = view.unproject(point); return [Math.max(-90, Math.min(90, lat)), Math.max(-180, Math.min(180, lng - world))]; }));
  };
  useEffect(() => {
    if (!drawing) return;
    const leave = (event: KeyboardEvent) => { if (event.key === 'Escape') { setDrawing(false); setTrace([]); } };
    window.addEventListener('keydown', leave);
    return () => window.removeEventListener('keydown', leave);
  }, [drawing]);

  useEffect(() => {
    const holder = box.current;
    if (!holder) return;
    const t = translator(lang);
    let stopped = false, started = false;
    let map: import('maplibre-gl').Map | undefined;

    const start = () => void import('maplibre-gl').then(({ default: maplibre }) => {
      if (stopped) return;
      const bounds = new maplibre.LngLatBounds();
      if (zone.length) for (const [lat, lng] of zone) bounds.extend([lng, lat]);
      else for (const p of items) bounds.extend([p.longitude, p.latitude]);
      const view = map = new maplibre.Map({
        container: holder, style: MAP_STYLE, bounds, fitBoundsOptions: zone.length ? { padding: 48, maxZoom: 17 } : { padding: 64, maxZoom: 14 }, attributionControl: { compact: true },
        dragRotate: false, pitchWithRotate: false, locale: { 'NavigationControl.ZoomIn': t('Zoom avant'), 'NavigationControl.ZoomOut': t('Zoom arrière') },
      });
      view.addControl(new maplibre.NavigationControl({ showCompass: false }));
      let ready = false;
      view.on('error', () => { if (!ready) setFailed(true); });
      let pins: import('maplibre-gl').Marker[] = [];
      let popup: import('maplibre-gl').Popup | undefined;

      const card = (p: MapItem) => {
        const link = document.createElement('a');
        link.href = p.href; link.className = 'mp-pop';
        if (p.thumb) { const img = document.createElement('img'); img.src = p.thumb; img.alt = ''; link.append(img); }
        const text = document.createElement('span');
        for (const [tag, value] of [['strong', p.price], ['b', p.title], ['small', p.area ? `${p.place} · ${t('Secteur approximatif')}` : p.place]]) { const line = document.createElement(tag); line.textContent = value; text.append(line); }
        link.append(text);
        return link;
      };
      const show = (group: MapItem[], at: [number, number]) => {
        popup?.remove();
        const content = document.createElement('div');
        content.className = 'mp-pops'; content.append(...group.map(card));
        popup = new maplibre.Popup({ offset: 20, maxWidth: '280px', closeButton: false }).setLngLat(at).setDOMContent(content).addTo(view);
      };
      // Pins that would overlap are gathered into one that counts them.
      const draw = () => {
        const focused = (document.activeElement as HTMLElement | null)?.dataset?.pin;
        pins.forEach((pin) => pin.remove()); pins = [];
        const groups: { x: number; y: number; items: MapItem[] }[] = [];
        for (const p of items) {
          const { x, y } = view.project([p.longitude, p.latitude]);
          const near = groups.find((g) => Math.hypot(g.x - x, g.y - y) < NEAR);
          if (near) near.items.push(p); else groups.push({ x, y, items: [p] });
        }
        for (const { items: group } of groups) {
          const lng = group.reduce((sum, p) => sum + p.longitude, 0) / group.length, lat = group.reduce((sum, p) => sum + p.latitude, 0) / group.length;
          const pin = document.createElement('button');
          const one = group.length === 1 ? group[0] : null;
          pin.type = 'button'; pin.className = `mp-pin${one ? '' : ' is-group'}${group.every((p) => p.area) ? ' is-area' : ''}`; pin.dataset.pin = group[0].id;
          pin.textContent = one ? one.pin : String(group.length);
          pin.addEventListener('click', (event) => {
            event.stopPropagation();
            const around = new maplibre.LngLatBounds(); group.forEach((p) => around.extend([p.longitude, p.latitude]));
            const [a, b] = [view.project(around.getSouthWest()), view.project(around.getNorthEast())];
            // The same place, or no zoom left to separate them: list the group.
            if (one || Math.hypot(a.x - b.x, a.y - b.y) < 1 || view.getZoom() >= 17) show(group, [lng, lat]);
            else view.fitBounds(around, { padding: 80, maxZoom: 17.5 });
          });
          const marker = new maplibre.Marker({ element: pin }).setLngLat([lng, lat]).addTo(view);
          pin.setAttribute('aria-label', one ? `${one.title}, ${one.price}` : t('{n} biens', { n: group.length })); // maplibre sets its own label
          pins.push(marker);
          if (pin.dataset.pin === focused) pin.focus();
        }
      };
      view.on('load', () => {
        ready = true;
        shownMap.current = view; setReady(true);
        const main = getComputedStyle(holder).getPropertyValue('--main').trim() || '#0e5c49';
        if (zone.length) {
          const ring = [...zone, zone[0]].map(([lat, lng]) => [lng, lat]);
          view.addSource('zone', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } } });
          view.addLayer({ id: 'zone', type: 'fill', source: 'zone', paint: { 'fill-color': main, 'fill-opacity': 0.1 } });
          // A dark edge: the pale colour of a dark model would be lost on the map.
          view.addLayer({ id: 'zone-edge', type: 'line', source: 'zone', layout: { 'line-join': 'round' }, paint: { 'line-color': '#17211e', 'line-width': 5, 'line-opacity': 0.6 } });
          view.addLayer({ id: 'zone-line', type: 'line', source: 'zone', layout: { 'line-join': 'round' }, paint: { 'line-color': main, 'line-width': 3 } });
        }
        const areas = items.filter((p) => p.area);
        if (areas.length) {
          view.addSource('areas', { type: 'geojson', data: { type: 'FeatureCollection', features: areas.map((p) => areaCircle(p.latitude, p.longitude)) } });
          view.addLayer({ id: 'areas', type: 'fill', source: 'areas', paint: { 'fill-color': main, 'fill-opacity': 0.14 } });
        }
        draw();
      });
      view.on('zoomend', () => { popup?.remove(); draw(); });
      view.on('resize', () => { if (ready) draw(); });
    }).catch(() => setFailed(true)); // no WebGL, or the library was blocked

    // Loaded only once visible: on phones, when the visitor asks for the map.
    const seen = new ResizeObserver(() => { if (!started && holder.clientWidth > 0 && holder.clientHeight > 0) { started = true; start(); } });
    seen.observe(holder);
    return () => { stopped = true; seen.disconnect(); shownMap.current = null; map?.remove(); };
  }, [items, lang, zone]);

  return (
    <>
      <button type="button" className="mp-toggle" aria-pressed={open} onClick={(event) => { const button = event.currentTarget; setOpen(!open); if (!open) requestAnimationFrame(() => button.scrollIntoView({ block: 'start' })); }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={open ? 'M4 6h16M4 12h16M4 18h16' : 'M9 4L3 6.500v13L9 17l6 3 6-2.500v-13L15 7zM9 4v13M15 7v13'} /></svg>
        {open ? tr('Afficher la liste') : tr('Afficher la carte')}
      </button>
      <div className="mp-map mp-results-map" role="group" aria-label={tr('Carte des biens')}>
        {failed ? <p className="mp-map-off" role="status">{tr('Carte indisponible pour le moment.')}</p> : <div ref={box} />}
        {drawing && !failed ? (
          <svg className="mp-sheet" aria-hidden="true"
            onPointerDown={(event) => { if (!event.isPrimary || event.button) return; event.currentTarget.setPointerCapture(event.pointerId); setSmall(false); setTrace([at(event)]); }}
            onPointerMove={(event) => { if (!event.isPrimary || !trace.length) return; const point = at(event); setTrace((line) => [...line, point]); }}
            onPointerUp={(event) => { if (event.isPrimary && trace.length) finish(); }}
            onPointerCancel={() => setTrace([])}>
            <polygon points={trace.map((point) => point.join()).join(' ')} />
          </svg>
        ) : null}
        <p className="mp-draw" aria-busy={waiting}>
          {drawing ? <button type="button" onClick={() => { setDrawing(false); setTrace([]); setSmall(false); }}>{tr('Annuler')}</button> : <>
            {ready && !failed ? <button type="button" disabled={waiting} onClick={() => { setDrawing(true); box.current?.parentElement?.scrollIntoView({ block: 'nearest' }); }}><Pen />{zone.length ? tr('Redessiner') : tr('Dessiner une zone')}</button> : null}
            {zone.length ? <button type="button" disabled={waiting} onClick={() => apply([])}>{tr('Effacer la zone')}</button> : null}
          </>}
          <span role="status">{drawing ? (small ? tr('Zone trop petite, recommencez.') : tr('Entourez la zone voulue d’un seul trait.')) : zone.length ? (total ? tr(total > 1 ? '{n} biens dans cette zone' : '{n} bien dans cette zone', { n: total }) : tr('Aucun bien dans cette zone')) : null}</span>
        </p>
      </div>
    </>
  );
}
