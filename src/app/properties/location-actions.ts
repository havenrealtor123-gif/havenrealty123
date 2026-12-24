'use server';

import { geocode } from '../../lib/geo/geocode';
import { createClient } from '../../lib/supabase/server';

export type Place = { latitude: number; longitude: number } | { error: string };

/** Find a place by name, once per click on "Rechercher". */
export async function findPlace(raw: string): Promise<Place> {
  const query = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (query.length < 2) return { error: 'Indiquez d’abord la ville ou le quartier.' };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée, reconnectez-vous.' };
  try {
    return (await geocode(query)) ?? { error: 'Lieu introuvable. Essayez seulement la ville, puis déplacez le repère.' };
  } catch (error) {
    return { error: error instanceof Error && error.message === 'busy' ? 'Service occupé. Réessayez dans quelques secondes.' : 'Recherche indisponible. Collez les coordonnées ou réessayez plus tard.' };
  }
}
