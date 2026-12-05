import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../lib/supabase/server';
import { createAdminClient } from '../../../lib/supabase/admin';
import { Nav } from '../../../components/nav';

export const metadata: Metadata = { title: 'Fiche propriété — Haven' };

const BUCKET = 'haven-media';

type Property = {
  tenant_id: string;
  id: string;
  address: string;
  city: string;
  transaction: string;
  status: string;
  price: number;
  surface: number | null;
  bedrooms: number | null;
  description: string;
  published: boolean;
};

export default async function PropertyDetailPage({ params }: PageProps<'/properties/[id]'>) {
  const { id } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect('/auth/login');
  }

  const { data } = await supabase
    .from('properties')
    .select('tenant_id, id, address, city, transaction, status, price, surface, bedrooms, description, published')
    .eq('id', id)
    .maybeSingle();
  if (!data) {
    notFound();
  }
  const p = data as Property;

  // Photos: read access confirmed by the RLS-scoped query above; Storage RLS
  // can't see auth.uid(), so list and sign with the service-role client.
  const admin = createAdminClient();
  const prefix = `${p.tenant_id}/properties/${id}`;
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

  // Linked inquiries (scoped to this property and the tenant, via RLS).
  const { data: inqData } = await supabase
    .from('inquiries')
    .select('id, kind, message, created_at, lead_id')
    .eq('property_id', id)
    .order('created_at', { ascending: false });
  const inquiries = (inqData ?? []) as { id: string; kind: string; message: string; created_at: string; lead_id: string }[];

  const { data: leadData } = await supabase.from('leads').select('id, name');
  const leadName = new Map(((leadData ?? []) as { id: string; name: string }[]).map((l) => [l.id, l.name]));

  const section: React.CSSProperties = { marginTop: 28 };
  const li: React.CSSProperties = { padding: '6px 0', borderBottom: '1px solid #eee' };

  return (
    <main style={{ maxWidth: 820, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <p style={{ margin: 0 }}>
        <Link href="/properties">← Toutes les propriétés</Link>
      </p>
      <h1 style={{ marginBottom: 4 }}>{p.address}</h1>
      <p style={{ marginTop: 0, color: '#555' }}>
        {p.city} · {p.transaction} · {p.status}
        {p.published ? ' · publiée' : ''}
      </p>

      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        <li style={li}>Prix : {Number(p.price).toLocaleString('fr-FR')} €</li>
        <li style={li}>Surface : {p.surface != null ? `${p.surface} m²` : '—'}</li>
        <li style={li}>Chambres : {p.bedrooms != null ? p.bedrooms : '—'}</li>
        {p.description ? (
          <li style={{ ...li, whiteSpace: 'pre-wrap' }}>Description : {p.description}</li>
        ) : null}
      </ul>

      <div style={{ marginTop: 16, display: 'flex', flexWrap: 'wrap', gap: 16 }}>
        <Link href={`/properties/${p.id}/edit`}>Modifier / gérer les photos</Link>
        <Link href={`/inquiries?property=${p.id}`}>+ Demande</Link>
      </div>

      <section style={section}>
        <h2 style={{ fontSize: 18 }}>Photos ({photos.length})</h2>
        {photos.length === 0 ? (
          <p style={{ color: '#888' }}>Aucune photo.</p>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {photos.map((ph) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={ph.path}
                src={ph.url}
                alt="Photo de la propriété"
                style={{ width: 180, height: 135, objectFit: 'cover', borderRadius: 6, border: '1px solid #e5e5e5' }}
              />
            ))}
          </div>
        )}
      </section>

      <section style={section}>
        <h2 style={{ fontSize: 18 }}>Demandes ({inquiries.length})</h2>
        {inquiries.length === 0 ? (
          <p style={{ color: '#888' }}>Aucune demande liée.</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {inquiries.map((i) => (
              <li key={i.id} style={{ ...li, whiteSpace: 'pre-wrap' }}>
                <Link href={`/inquiries/${i.id}/edit`}>
                  <strong>{i.kind}</strong>
                </Link>
                {` · ${leadName.get(i.lead_id) ?? '—'} · ${new Date(i.created_at).toLocaleDateString('fr-FR')}`}
                <br />
                {i.message.length > 160 ? `${i.message.slice(0, 160)}…` : i.message}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
