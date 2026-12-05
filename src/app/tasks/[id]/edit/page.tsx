import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../../lib/supabase/server';
import { Nav } from '../../../../components/nav';
import { TaskEditForm, type TaskValues } from './edit-form';
import type { LeadOption } from '../../task-form';
import { getAssignees } from '../../../../lib/assignees';

export const metadata: Metadata = { title: 'Modifier la tâche — Haven' };

export default async function EditTaskPage({ params }: PageProps<'/tasks/[id]/edit'>) {
  const { id } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect('/auth/login');
  }

  // RLS scopes this to the user's tenant; an id from another tenant returns null.
  const { data } = await supabase
    .from('tasks')
    .select('id, title, due, lead_id, assigned_to')
    .eq('id', id)
    .maybeSingle();

  if (!data) {
    notFound();
  }
  const task = data as TaskValues;

  const { data: leadData } = await supabase.from('leads').select('id, name').order('name');
  const leads = (leadData ?? []) as LeadOption[];
  const assignees = await getAssignees();

  return (
    <main style={{ maxWidth: 720, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <h1 style={{ marginTop: 0 }}>Modifier la tâche</h1>
      <TaskEditForm task={task} leads={leads} assignees={assignees} />
    </main>
  );
}
