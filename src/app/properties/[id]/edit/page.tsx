import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../../lib/supabase/server';
import { Nav } from '../../../../components/nav';
import { PropertyEditForm, type PropertyValues } from './edit-form';

export const metadata: Metadata = { title: 'Modifier la propriété — Haven' };

export default async function EditPropertyPage({ params }: PageProps<'/properties/[id]/edit'>) {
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
    .from('properties')
    .select('id, address, city, status, transaction, price, surface, bedrooms, description')
    .eq('id', id)
    .maybeSingle();

  if (!data) {
    notFound();
  }
  const property = data as PropertyValues;

  return (
    <main style={{ maxWidth: 820, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <h1 style={{ marginTop: 0 }}>Modifier la propriété</h1>
      <PropertyEditForm property={property} />
    </main>
  );
}
