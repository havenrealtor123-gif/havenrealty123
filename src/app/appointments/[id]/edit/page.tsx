import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../../lib/supabase/server';
import { Nav } from '../../../../components/nav';
import { AppointmentEditForm, type AppointmentValues } from './edit-form';
import type { LeadOption } from '../../appointment-form';

export const metadata: Metadata = { title: 'Modifier le rendez-vous — Haven' };

export default async function EditAppointmentPage({ params }: PageProps<'/appointments/[id]/edit'>) {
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
    .from('appointments')
    .select('id, title, starts_at, lead_id')
    .eq('id', id)
    .maybeSingle();

  if (!data) {
    notFound();
  }
  const appointment = data as AppointmentValues;

  const { data: leadData } = await supabase.from('leads').select('id, name').order('name');
  const leads = (leadData ?? []) as LeadOption[];

  return (
    <main style={{ maxWidth: 720, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <h1 style={{ marginTop: 0 }}>Modifier le rendez-vous</h1>
      <AppointmentEditForm appointment={appointment} leads={leads} />
    </main>
  );
}
