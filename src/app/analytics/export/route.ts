import { createClient } from '../../../lib/supabase/server';
import { buildCsv, csvResponse } from '../../../lib/csv';
import { STAGES } from '../../leads/constants';

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return Response.redirect(new URL('/auth/login', request.url), 302);
  }

  const [leadsRes, propsRes] = await Promise.all([
    supabase.from('leads').select('id, stage'),
    supabase.from('properties').select('id, views'),
  ]);
  if (leadsRes.error || propsRes.error) return new Response('Export indisponible.', { status: 500 });
  const leads = (leadsRes.data ?? []) as { id: string; stage: string }[];
  const properties = (propsRes.data ?? []) as { id: string; views: number }[];

  const won = leads.filter((l) => l.stage === 'Gagné').length;
  const rate = leads.length ? Math.round((won / leads.length) * 100) : 0;
  const totalViews = properties.reduce((s, p) => s + (p.views || 0), 0);

  const rows: [string, string | number][] = [
    ['Prospects', leads.length],
    ['Conversion %', rate],
    ['Vues', totalViews],
    ...STAGES.map((s) => [s, leads.filter((l) => l.stage === s).length] as [string, number]),
  ];

  const csv = buildCsv(['Indicateur', 'Valeur'], rows);
  return csvResponse(csv, 'haven-analytics.csv');
}
