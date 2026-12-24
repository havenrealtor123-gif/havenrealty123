'use client';

import { useEffect, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { areaCircle, MAP_STYLE } from '../../../components/location-map';
import { translator, type Lang } from '../../../core/i18n';

/** What the map receives: never an address, and in "secteur" mode only the rounded centre of the area. */
export type MapItem = { id: string; href: string; title: string; place: string; price: string; pin: string; thumb: string; latitude: number; longitude: number; area: boolean };

const NEAR = 46; // pixels under which two pins would overlap

export function MicropageResultsMap({ lang, items }: { lang: Lang; items: MapItem[] }) {
  const tr = translator(lang);
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false); // phones and tablets: list or map
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const holder = box.current;
    if (!holder) return;
    const t = translator(lang);
    let stopped = false, started = false;
    let map: import('maplibre-gl').Map | undefined;

    const start = () => void import('maplibre-gl').then(({ default: maplibre }) => {
      if (stopped) return;
      const bounds = new maplibre.LngLatBounds();
      for (const p of items) bounds.extend([p.longitude, p.latitude]);
      const view = map = new maplibre.Map({
        container: holder, style: MAP_STYLE, bounds, fitBoundsOptions: { padding: 64, maxZoom: 14 }, attributionControl: { compact: true },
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
        const areas = items.filter((p) => p.area);
        if (areas.length) {
          const main = getComputedStyle(holder).getPropertyValue('--main').trim() || '#0e5c49';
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
    return () => { stopped = true; seen.disconnect(); map?.remove(); };
  }, [items, lang]);

  return (
    <>
      <button type="button" className="mp-toggle" aria-pressed={open} onClick={(event) => { const button = event.currentTarget; setOpen(!open); if (!open) requestAnimationFrame(() => button.scrollIntoView({ block: 'start' })); }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={open ? 'M4 6h16M4 12h16M4 18h16' : 'M9 4L3 6.500v13L9 17l6 3 6-2.500v-13L15 7zM9 4v13M15 7v13'} /></svg>
        {open ? tr('Afficher la liste') : tr('Afficher la carte')}
      </button>
      <div className="mp-map mp-results-map" role="group" aria-label={tr('Carte des biens')}>
        {failed ? <p className="mp-map-off" role="status">{tr('Carte indisponible pour le moment.')}</p> : <div ref={box} />}
      </div>
    </>
  );
}
