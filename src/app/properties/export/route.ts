import { createClient } from '../../../lib/supabase/server';
import { buildCsv, csvResponse } from '../../../lib/csv';

type Row = {
  address: string;
  city: string;
  type: string;
  transaction: string;
  status: string;
  price: number;
  surface: number | null;
  bedrooms: number | null;
  published: boolean;
  views: number;
  favorites: number;
  description: string | null;
};

const STATUSES = ['Actif', 'Sous contrat', 'Brouillon', 'Vendu', 'Loué', 'Archivé'];

/**
 * Export the current user's properties as a CSV download. Mirrors the filters of
 * the /properties list (q, status, published) so the file matches what the user
 * sees. RLS scopes the rows to the user's tenant; an unauthenticated visitor is
 * redirected to login.
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return Response.redirect(new URL('/auth/login', request.url), 302);
  }

  const params = new URL(request.url).searchParams;
  const q = (params.get('q') ?? '').trim();
  const status = params.get('status') ?? '';
  const published = params.get('published') ?? '';
  const safeQ = q.replace(/[,()%*\\]/g, '').trim();

  let query = supabase
    .from('properties')
    .select('address, city, type, transaction, status, price, surface, bedrooms, published, views, favorites, description')
    .not('id', 'like', 'mls-%') // MLS listings are licensed to be shown here, not to be redistributed
    .order('city');
  if (safeQ) query = query.or(`address.ilike.%${safeQ}%,city.ilike.%${safeQ}%`);
  if (status && STATUSES.includes(status)) query = query.eq('status', status);
  if (published === 'true' || published === 'false') query = query.eq('published', published === 'true');
  const { data, error } = await query;
  if (error) return new Response('Export indisponible.', { status: 500 });
  const properties = (data ?? []) as Row[];

  const csv = buildCsv(
    ['Adresse', 'Ville', 'Type', 'Transaction', 'Statut', 'Prix', 'Surface', 'Chambres', 'Publié', 'Vues', 'Favoris', 'Description'],
    properties.map((p) => [
      p.address,
      p.city,
      p.type,
      p.transaction,
      p.status,
      p.price,
      p.surface,
      p.bedrooms,
      p.published ? 'Oui' : 'Non',
      p.views,
      p.favorites,
      p.description,
    ]),
  );

  return csvResponse(csv, 'proprietes.csv');
}
