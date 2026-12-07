import { createClient } from '../../../lib/supabase/server';
import { buildCsv, csvResponse } from '../../../lib/csv';
import { STAGES } from '../constants';

type Row = {
  name: string;
  email: string;
  phone: string | null;
  stage: string;
  source: string | null;
  notes: string | null;
};

/**
 * Export the current user's leads as a CSV download. Mirrors the filters of the
 * /leads list (q, stage) so the file matches what the user sees. RLS scopes the
 * rows to the user's tenant; an unauthenticated visitor is redirected to login.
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
  const stage = params.get('stage') ?? '';
  const assignee = params.get('assignee') ?? '';
  const safeQ = q.replace(/[,()%*\\]/g, '').trim();

  let query = supabase.from('leads').select('name, email, phone, stage, source, notes').order('name');
  if (safeQ) query = query.or(`name.ilike.%${safeQ}%,email.ilike.%${safeQ}%`);
  if (stage && STAGES.includes(stage)) query = query.eq('stage', stage);
  // Mirror the list's assignee filter (me / none / a member's user_id). RLS
  // keeps a member id from another tenant from matching anything.
  if (assignee === 'me') query = query.eq('assigned_to', user.id);
  else if (assignee === 'none') query = query.is('assigned_to', null);
  else if (assignee !== '') query = query.eq('assigned_to', assignee);
  const { data, error } = await query;
  if (error) return new Response('Export indisponible.', { status: 500 });
  const leads = (data ?? []) as Row[];

  const csv = buildCsv(
    ['Nom', 'Email', 'Téléphone', 'Étape', 'Source', 'Notes'],
    leads.map((l) => [l.name, l.email, l.phone, l.stage, l.source, l.notes]),
  );

  return csvResponse(csv, 'leads.csv');
}
