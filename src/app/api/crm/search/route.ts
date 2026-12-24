import { createClient } from '../../../../lib/supabase/server';

/** Quick search of the header: listings and leads of the active workspace (RLS-scoped). */
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Session expirée.' }, { status: 401 });

  // Same sanitising as the listings and leads pages: these characters are PostgREST syntax.
  const q = (new URL(request.url).searchParams.get('q') ?? '').replace(/[,()%*\\"]/g, '').trim().slice(0, 80);
  if (q.length < 2) return Response.json({ properties: [], leads: [] });

  const [properties, leads] = await Promise.all([
    supabase.from('properties').select('id, address, city, type, status').or(`address.ilike.%${q}%,city.ilike.%${q}%`).order('address').limit(6),
    supabase.from('leads').select('id, name, email, phone, stage').or(`name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%`).order('name').limit(6),
  ]);
  if (properties.error || leads.error) return Response.json({ error: 'Recherche indisponible.' }, { status: 500 });
  return Response.json({ properties: properties.data, leads: leads.data }, { headers: { 'Cache-Control': 'no-store' } });
}
