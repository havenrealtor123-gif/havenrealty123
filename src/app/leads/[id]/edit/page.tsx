import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../../lib/supabase/server';
import { Nav } from '../../../../components/nav';
import { LeadEditForm, type LeadValues } from './edit-form';
import { getAssignees } from '../../../../lib/assignees';

export const metadata: Metadata = { title: 'Modifier le lead — Haven' };

export default async function EditLeadPage({ params }: PageProps<'/leads/[id]/edit'>) {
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
    .from('leads')
    .select('id, name, email, phone, stage, source, notes, assigned_to')
    .eq('id', id)
    .maybeSingle();

  if (!data) {
    notFound();
  }
  const lead = data as LeadValues;
  const assignees = await getAssignees();

  return (
    <main style={{ maxWidth: 720, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <h1 style={{ marginTop: 0 }}>Modifier le lead</h1>
      <LeadEditForm lead={lead} assignees={assignees} />
    </main>
  );
}
