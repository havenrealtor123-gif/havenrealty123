'use client';

import { useEffect, useRef } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';

// OpenFreeMap needs no key. Any MapLibre style URL can replace it without a code change.
export const MAP_STYLE = process.env.NEXT_PUBLIC_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/liberty';

/** A circle of about 700 m, drawn instead of a pin when only the area is shown. */
export const areaCircle = (latitude: number, longitude: number) => ({
  type: 'Feature' as const, properties: {},
  geometry: { type: 'Polygon' as const, coordinates: [Array.from({ length: 65 }, (_, i) => {
    const angle = (i / 64) * 2 * Math.PI;
    return [longitude + (0.7 / (111.32 * Math.cos((latitude * Math.PI) / 180))) * Math.cos(angle), latitude + (0.7 / 110.57) * Math.sin(angle)];
  })] },
});

/**
 * Map of a listing. With `onMove` (CRM) the marker can be dragged or placed by a
 * click; without it (public page) the map is read-only.
 */
export function LocationMap({ latitude, longitude, exact, onMove, onFail }: {
  latitude: number; longitude: number; exact: boolean;
  onMove?: (latitude: number, longitude: number) => void; onFail?: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const move = useRef(onMove);
  const fail = useRef(onFail);
  const place = useRef<((latitude: number, longitude: number) => void) | null>(null);
  useEffect(() => { move.current = onMove; fail.current = onFail; });

  useEffect(() => {
    let stopped = false;
    let map: import('maplibre-gl').Map | undefined;
    void import('maplibre-gl').then(({ default: maplibre }) => {
      if (stopped || !box.current) return;
      map = new maplibre.Map({ container: box.current, style: MAP_STYLE, center: [longitude, latitude], zoom: exact ? 15 : 13, cooperativeGestures: !move.current, attributionControl: { compact: false } });
      map.addControl(new maplibre.NavigationControl({ showCompass: false }));
      let ready = false;
      // A tile error after loading is harmless; a style that never loads is not.
      map.on('error', () => { if (!ready) fail.current?.(); });
      const pin = exact || move.current ? new maplibre.Marker({ color: '#0e5c49', draggable: Boolean(move.current) }).setLngLat([longitude, latitude]).addTo(map) : null;
      const show = (lat: number, lng: number) => {
        pin?.setLngLat([lng, lat]);
        (map?.getSource('area') as import('maplibre-gl').GeoJSONSource | undefined)?.setData(areaCircle(lat, lng));
      };
      map.on('load', () => {
        ready = true;
        if (exact || !map) return;
        map.addSource('area', { type: 'geojson', data: areaCircle(pin?.getLngLat().lat ?? latitude, pin?.getLngLat().lng ?? longitude) });
        map.addLayer({ id: 'area', type: 'fill', source: 'area', paint: { 'fill-color': '#0e5c49', 'fill-opacity': 0.2, 'fill-outline-color': '#0e5c49' } });
      });
      place.current = (lat, lng) => { show(lat, lng); map?.easeTo({ center: [lng, lat] }); };
      if (move.current && pin) {
        const done = (lat: number, lng: number) => { show(lat, lng); move.current?.(Number(lat.toFixed(6)), Number(lng.toFixed(6))); };
        pin.on('dragend', () => done(pin.getLngLat().lat, pin.getLngLat().lng));
        map.on('click', (event) => done(event.lngLat.lat, event.lngLat.lng));
      }
    }).catch(() => fail.current?.()); // no WebGL, or the library was blocked
    return () => { stopped = true; place.current = null; map?.remove(); };
    // Position changes are applied by the effect below, without rebuilding the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exact]);

  useEffect(() => { place.current?.(latitude, longitude); }, [latitude, longitude]);
  return <div ref={box} style={{ position: 'absolute', inset: 0 }} />;
}
