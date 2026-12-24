export type Position = { latitude: number; longitude: number };

const known = new Map<string, Position | null>();
let next = 0;

/**
 * Position of a place, or null when unknown. Server only. Nominatim allows about
 * one request per second for the whole application, hence the queue and the cache.
 * GEOCODER_URL can point to another Nominatim-compatible service.
 * Throws 'busy' when the queue is too long, or when the service is unavailable.
 */
export async function geocode(query: string, timeout = 8000): Promise<Position | null> {
  const key = query.toLowerCase();
  if (!known.has(key)) {
    const wait = Math.max(0, next - Date.now());
    if (wait > 5000) throw new Error('busy');
    next = Math.max(next, Date.now()) + 1100;
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    const url = new URL(process.env.GEOCODER_URL || 'https://nominatim.openstreetmap.org/search');
    url.search = new URLSearchParams({ q: query, format: 'jsonv2', limit: '1' }).toString();
    const response = await fetch(url, {
      headers: { 'User-Agent': process.env.GEOCODER_USER_AGENT || 'real-estate-crm/1.0', 'Accept-Language': 'fr' },
      signal: AbortSignal.timeout(timeout),
    });
    if (!response.ok) throw new Error(String(response.status));
    const [found] = (await response.json()) as { lat: string; lon: string }[];
    const latitude = Number(found?.lat), longitude = Number(found?.lon);
    if (known.size > 500) known.clear();
    known.set(key, found && Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : null);
  }
  return known.get(key) ?? null;
}

/** Centre of the neighbourhood, or of the town. The address is never sent. Never blocks a save: null on any problem. */
export async function areaCentre(place: { neighborhood: string; city: string; state: string }): Promise<Position | null> {
  try {
    const town = [place.city, place.state].filter(Boolean).join(', ');
    return (place.neighborhood ? await geocode(`${place.neighborhood}, ${town}`, 4000) : null) ?? await geocode(town, 4000);
  } catch {
    return null;
  }
}
