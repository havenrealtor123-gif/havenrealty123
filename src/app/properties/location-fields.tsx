'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { LocationMap } from '../../components/location-map';
import { findPlace } from './location-actions';

export type LocationValues = {
  location_mode: 'exact' | 'area';
  latitude: number | null;
  longitude: number | null;
  area_latitude: number | null;
  area_longitude: number | null;
};
type Position = { latitude: number; longitude: number } | null;
const at = (latitude?: number | null, longitude?: number | null): Position =>
  latitude != null && longitude != null ? { latitude, longitude } : null;
const written = (position: Position) => (position ? `${position.latitude}, ${position.longitude}` : '');

/**
 * "Localisation publique" block of the property forms. The exact pin and the area
 * centre are two separate positions, so the area never hints at the address.
 */
export function LocationFields({ value }: { value?: LocationValues }) {
  const root = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'exact' | 'area'>(value?.location_mode ?? 'exact');
  const [exact, setExact] = useState(() => at(value?.latitude, value?.longitude));
  const [area, setArea] = useState(() => at(value?.area_latitude, value?.area_longitude));
  const [message, setMessage] = useState('');
  const [typed, setTyped] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const position = mode === 'exact' ? exact : area;
  const setPosition = (next: Position) => { (mode === 'exact' ? setExact : setArea)(next); setTyped(null); };

  // React resets the form after a submission; follow it.
  useEffect(() => {
    const form = root.current?.closest('form');
    const reset = () => {
      setMode(value?.location_mode ?? 'exact');
      setExact(at(value?.latitude, value?.longitude));
      setArea(at(value?.area_latitude, value?.area_longitude));
      setTyped(null); setMessage('');
    };
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, [value]);

  const search = () => {
    const form = root.current?.closest('form');
    if (!form) return;
    const data = new FormData(form);
    const part = (name: string) => String(data.get(name) ?? '').trim();
    // In area mode the address is not part of the search.
    const words = mode === 'exact' ? [part('address'), part('zip'), part('city'), part('state')] : [part('neighborhood'), part('city'), part('state')];
    start(async () => {
      const found = await findPlace(words.filter(Boolean).join(', '));
      if ('error' in found) { setMessage(found.error); return; }
      setPosition(found);
      setMessage(mode === 'exact' ? 'Vérifiez le repère et déplacez-le si besoin.' : 'Vérifiez le centre du secteur.');
    });
  };
  const type = (text: string) => {
    setTyped(text);
    if (!text.trim()) { (mode === 'exact' ? setExact : setArea)(null); return; }
    const match = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(text);
    if (match && Math.abs(Number(match[1])) <= 90 && Math.abs(Number(match[2])) <= 180) (mode === 'exact' ? setExact : setArea)({ latitude: Number(match[1]), longitude: Number(match[2]) });
  };

  return (
    <div ref={root} className="stack">
      <input type="hidden" name="latitude" value={exact?.latitude ?? ''} />
      <input type="hidden" name="longitude" value={exact?.longitude ?? ''} />
      <input type="hidden" name="area_latitude" value={area?.latitude ?? ''} />
      <input type="hidden" name="area_longitude" value={area?.longitude ?? ''} />
      <div className="form-field">
        <label htmlFor="pl-mode">Ce que voit le visiteur</label>
        <select id="pl-mode" name="location_mode" value={mode} onChange={(event) => { setMode(event.target.value as 'exact' | 'area'); setTyped(null); setMessage(''); }}>
          <option value="exact">Adresse exacte</option>
          <option value="area">Secteur seulement</option>
        </select>
      </div>
      <p className="tiny muted" style={{ margin: 0 }}>
        {mode === 'exact'
          ? 'L’adresse et sa position sont affichées sur votre site.'
          : 'L’adresse n’est jamais transmise au visiteur, quel que soit votre type de site. Évitez de l’écrire dans le titre ou la description.'}
      </p>
      <div className="inline" style={{ flexWrap: 'wrap', gap: 8 }}>
        <button type="button" className="btn" onClick={search} disabled={pending}>
          {pending ? 'Recherche…' : mode === 'exact' ? 'Rechercher l’adresse' : 'Rechercher le secteur'}
        </button>
        {position ? <button type="button" className="btn ghost" onClick={() => { setPosition(null); setMessage(''); }}>Retirer la carte</button> : null}
      </div>
      <div className="form-field">
        <label htmlFor="pl-position">Coordonnées (facultatif)</label>
        <input id="pl-position" value={typed ?? written(position)} onChange={(event) => type(event.target.value)} placeholder="9.5092, -13.7122" autoComplete="off" />
      </div>
      {message ? <p className="small muted" role="status" style={{ margin: 0 }}>{message}</p> : null}
      {position ? (
        <div className="map-box">
          <LocationMap key={mode} latitude={position.latitude} longitude={position.longitude} exact={mode === 'exact'}
            onMove={(latitude, longitude) => setPosition({ latitude, longitude })} onFail={() => setMessage('Carte indisponible. Les coordonnées restent enregistrées.')} />
        </div>
      ) : <p className="small muted" style={{ margin: 0 }}>{mode === 'exact' ? 'Sans position exacte, la carte de votre site montre la zone approximative de la ville.' : 'Le centre du secteur sera cherché à l’enregistrement.'}</p>}
    </div>
  );
}
