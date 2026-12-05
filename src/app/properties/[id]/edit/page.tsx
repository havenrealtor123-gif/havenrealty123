import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../../lib/supabase/server';
import { createAdminClient } from '../../../../lib/supabase/admin';
import { Nav } from '../../../../components/nav';
import { PropertyEditForm, type PropertyValues } from './edit-form';
import { PhotoUploader } from './photo-uploader';
import { deletePropertyPhoto } from '../../photo-actions';

export const metadata: Metadata = { title: 'Modifier la propriété — Haven' };

const BUCKET = 'haven-media';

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
    .select('tenant_id, id, address, city, status, transaction, price, surface, bedrooms, description')
    .eq('id', id)
    .maybeSingle();

  if (!data) {
    notFound();
  }
  const row = data as PropertyValues & { tenant_id: string };
  const property = row;

  // Photos live under {tenant_id}/properties/{id}/ in the private bucket.
  // Read access to this property was just confirmed by the RLS-scoped query
  // above; Storage RLS can't see the user's auth.uid(), so list and sign with
  // the service-role client (server-only).
  const admin = createAdminClient();
  const prefix = `${row.tenant_id}/properties/${id}`;
  const { data: files } = await admin.storage.from(BUCKET).list(prefix, {
    limit: 100,
    sortBy: { column: 'name', order: 'asc' },
  });
  const paths = (files ?? []).filter((f) => f.id !== null).map((f) => `${prefix}/${f.name}`);

  let photos: { path: string; url: string }[] = [];
  if (paths.length > 0) {
    const { data: signed } = await admin.storage.from(BUCKET).createSignedUrls(paths, 3600);
    photos = (signed ?? [])
      .filter((s) => s.signedUrl && s.path)
      .map((s) => ({ path: s.path as string, url: s.signedUrl as string }));
  }

  const card: React.CSSProperties = { display: 'grid', gap: 6, justifyItems: 'center' };

  return (
    <main style={{ maxWidth: 820, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <h1 style={{ marginTop: 0 }}>Modifier la propriété</h1>
      <PropertyEditForm property={property} />

      <h2 style={{ fontSize: 18, marginTop: 32 }}>Photos</h2>
      {photos.length === 0 ? (
        <p style={{ marginTop: 0 }}>Aucune photo pour l’instant.</p>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginBottom: 16 }}>
          {photos.map((ph) => (
            <div key={ph.path} style={card}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ph.url}
                alt="Photo de la propriété"
                style={{ width: 180, height: 135, objectFit: 'cover', borderRadius: 6, display: 'block', border: '1px solid #e5e5e5' }}
              />
              <form action={deletePropertyPhoto}>
                <input type="hidden" name="path" value={ph.path} />
                <input type="hidden" name="propertyId" value={id} />
                <button type="submit" style={{ padding: '4px 8px', cursor: 'pointer', color: '#c0262d' }}>
                  Supprimer
                </button>
              </form>
            </div>
          ))}
        </div>
      )}

      <PhotoUploader propertyId={id} />
    </main>
  );
}
