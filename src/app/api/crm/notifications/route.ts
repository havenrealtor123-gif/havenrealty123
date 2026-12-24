import { createClient } from '../../../../lib/supabase/server';
import { todayKey } from '../../../../lib/ui/format';

/** What the bell shows: overdue tasks and inquiries nobody has handled yet (RLS-scoped). */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Session expirée.' }, { status: 401 });

  const [tasks, inquiries] = await Promise.all([
    supabase.from('tasks').select('id, title, due', { count: 'exact' }).eq('done', false).lt('due', todayKey()).order('due').limit(5),
    supabase.from('inquiries').select('id, kind, message, created_at', { count: 'exact' }).eq('status', 'Nouvelle').order('created_at', { ascending: false }).limit(5),
  ]);
  if (tasks.error || inquiries.error) return Response.json({ error: 'Notifications indisponibles.' }, { status: 500 });
  return Response.json(
    { tasks: tasks.data, inquiries: inquiries.data, total: (tasks.count ?? 0) + (inquiries.count ?? 0) },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
