'use client';

import { useEffect, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MAP_STYLE } from '../../../components/location-map';

export type SearchPin = { id: string; href: string; title: string; price: string; latitude: number; longitude: number; thumb: string };

/** Loaded only when the visitor opens it. Every pin is an ordinary link. */
export function SearchMap({ pins, open, failed }: { pins: SearchPin[]; open: string; failed: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    if (!shown) return;
    let stopped = false;
    let map: import('maplibre-gl').Map | undefined;
    void import('maplibre-gl').then(({ default: maplibre }) => {
      if (stopped || !box.current) return;
      const bounds = new maplibre.LngLatBounds();
      for (const pin of pins) bounds.extend([pin.longitude, pin.latitude]);
      map = new maplibre.Map({ container: box.current, style: MAP_STYLE, bounds, fitBoundsOptions: { padding: 60, maxZoom: 14 }, cooperativeGestures: true });
      map.addControl(new maplibre.NavigationControl({ showCompass: false }));
      for (const pin of pins) {
        const link = document.createElement('a');
        link.className = 'hps-pin'; link.href = pin.href; link.textContent = pin.price; link.title = pin.title; link.setAttribute('aria-label', `${pin.title}, ${pin.price}`);
        new maplibre.Marker({ element: link }).setLngLat([pin.longitude, pin.latitude]).addTo(map);
      }
    }).catch(() => setBroken(true)); // no WebGL, or the library was blocked
    return () => { stopped = true; map?.remove(); };
  }, [shown, pins]);
  return (
    <details className="hps-map" onToggle={(event) => setShown(event.currentTarget.open)}>
      <summary>{open} ({pins.length})</summary>
      {broken ? <p>{failed}</p> : <div ref={box} />}
    </details>
  );
}
