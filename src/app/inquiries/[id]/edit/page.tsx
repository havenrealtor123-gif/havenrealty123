import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../../lib/supabase/server';
import { Nav } from '../../../../components/nav';
import { InquiryEditForm, type InquiryValues } from './edit-form';
import type { LeadOption, PropertyOption } from '../../inquiry-form';

export const metadata: Metadata = { title: 'Modifier la demande — Haven' };

export default async function EditInquiryPage({ params }: PageProps<'/inquiries/[id]/edit'>) {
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
    .from('inquiries')
    .select('id, lead_id, property_id, kind, message')
    .eq('id', id)
    .maybeSingle();

  if (!data) {
    notFound();
  }
  const inquiry = data as InquiryValues;

  const { data: leadData } = await supabase.from('leads').select('id, name').order('name');
  const leads = (leadData ?? []) as LeadOption[];

  const { data: propData } = await supabase.from('properties').select('id, address, city').order('city');
  const propRows = (propData ?? []) as { id: string; address: string; city: string }[];
  const properties: PropertyOption[] = propRows.map((p) => ({ id: p.id, label: `${p.address}, ${p.city}` }));

  return (
    <main style={{ maxWidth: 720, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <h1 style={{ marginTop: 0 }}>Modifier la demande</h1>
      <InquiryEditForm inquiry={inquiry} leads={leads} properties={properties} />
    </main>
  );
}
