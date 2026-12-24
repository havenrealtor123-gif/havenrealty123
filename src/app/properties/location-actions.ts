'use server';

import { createClient } from '../../lib/supabase/server';

export type Place = { latitude: number; longitude: number } | { error: string };

const known = new Map<string, { latitude: number; longitude: number } | null>();
let next = 0;

/**
 * Find a place by name, once per click on "Rechercher". Nominatim allows about
 * one request per second for the whole application, hence the queue and the cache.
 * GEOCODER_URL can point to another Nominatim-compatible service.
 */
export async function findPlace(raw: string): Promise<Place> {
  const query = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (query.length < 2) return { error: 'Indiquez d’abord la ville ou le quartier.' };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée, reconnectez-vous.' };

  const key = query.toLowerCase();
  if (!known.has(key)) {
    const wait = Math.max(0, next - Date.now());
    if (wait > 5000) return { error: 'Service occupé. Réessayez dans quelques secondes.' };
    next = Math.max(next, Date.now()) + 1100;
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      const url = new URL(process.env.GEOCODER_URL || 'https://nominatim.openstreetmap.org/search');
      url.search = new URLSearchParams({ q: query, format: 'jsonv2', limit: '1' }).toString();
      const response = await fetch(url, {
        headers: { 'User-Agent': process.env.GEOCODER_USER_AGENT || 'real-estate-crm/1.0', 'Accept-Language': 'fr' },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error(String(response.status));
      const [found] = (await response.json()) as { lat: string; lon: string }[];
      const latitude = Number(found?.lat), longitude = Number(found?.lon);
      if (known.size > 500) known.clear();
      known.set(key, found && Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : null);
    } catch {
      return { error: 'Recherche indisponible. Collez les coordonnées ou réessayez plus tard.' };
    }
  }
  return known.get(key) ?? { error: 'Lieu introuvable. Essayez seulement la ville, puis déplacez le repère.' };
}
