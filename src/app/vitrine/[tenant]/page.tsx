import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { createClient } from '../../../lib/supabase/server';
import { createAdminClient } from '../../../lib/supabase/admin';

export const metadata: Metadata = { title: 'Nos biens — Haven' };

const BUCKET = 'haven-media';

type Property = {
  id: string;
  address: string;
  city: string;
  transaction: string;
  price: number;
  surface: number | null;
  bedrooms: number | null;
  description: string;
};

/**
 * Public storefront: the published listings of one tenant, viewable without an
 * account. Properties/tenants are readable only by members under RLS (and the
 * service_role has no grant on them), so the public data comes from SECURITY
 * DEFINER functions granted to anon that return only an active tenant's name and
 * its published listings. Photos are signed with the service-role client (which
 * can access Storage).
 */
export default async function VitrinePage({ params }: PageProps<'/vitrine/[tenant]'>) {
  const { tenant } = await params;

  const supabase = await createClient();

  const { data: name } = await supabase.rpc('haven_public_tenant', { target: tenant });
  if (!name) {
    notFound();
  }
  const tenantName = name as string;

  const { data: listData } = await supabase.rpc('haven_public_listings', { target: tenant });
  const properties = (listData ?? []) as Property[];

  // First photo per property (public via a short-lived signed URL).
  const admin = createAdminClient();
  const thumb = new Map<string, string>();
  if (properties.length > 0) {
    const found = await Promise.all(
      properties.map(async (p) => {
        const { data: files } = await admin.storage
          .from(BUCKET)
          .list(`${tenant}/properties/${p.id}`, { limit: 1, sortBy: { column: 'name', order: 'asc' } });
        const file = (files ?? []).find((f) => f.id !== null);
        return file ? { id: p.id, path: `${tenant}/properties/${p.id}/${file.name}` } : null;
      }),
    );
    const paths = found.filter((x): x is { id: string; path: string } => x !== null);
    if (paths.length > 0) {
      const { data: signed } = await admin.storage.from(BUCKET).createSignedUrls(
        paths.map((x) => x.path),
        3600,
      );
      (signed ?? []).forEach((s, i) => {
        if (s.signedUrl) thumb.set(paths[i].id, s.signedUrl);
      });
    }
  }

  const card: React.CSSProperties = {
    border: '1px solid #e5e5e5',
    borderRadius: 10,
    overflow: 'hidden',
    background: '#fff',
  };

  return (
    <main style={{ maxWidth: 1000, margin: '0 auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <header style={{ padding: '24px 0 8px' }}>
        <h1 style={{ margin: 0 }}>{tenantName}</h1>
        <p style={{ color: '#666', marginTop: 4 }}>Nos biens disponibles</p>
      </header>

      {properties.length === 0 ? (
        <p style={{ color: '#666' }}>Aucun bien publié pour le moment.</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
          {properties.map((p) => (
            <article key={p.id} style={card}>
              {thumb.has(p.id) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={thumb.get(p.id)}
                  alt=""
                  style={{ width: '100%', height: 170, objectFit: 'cover', display: 'block' }}
                />
              ) : (
                <div style={{ width: '100%', height: 170, background: '#f3f3f3' }} />
              )}
              <div style={{ padding: 14 }}>
                <div style={{ fontSize: 18, fontWeight: 700 }}>{Number(p.price).toLocaleString('fr-FR')} €</div>
                <div style={{ marginTop: 2 }}>{p.address}</div>
                <div style={{ color: '#666' }}>
                  {p.city} · {p.transaction}
                </div>
                <div style={{ marginTop: 6, color: '#666', fontSize: 14 }}>
                  {[p.surface != null ? `${p.surface} m²` : null, p.bedrooms != null ? `${p.bedrooms} ch.` : null]
                    .filter(Boolean)
                    .join(' · ') || ' '}
                </div>
                {p.description ? (
                  <p style={{ marginTop: 8, fontSize: 14, color: '#444' }}>
                    {p.description.length > 160 ? `${p.description.slice(0, 160)}…` : p.description}
                  </p>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}

      <footer style={{ marginTop: 32, paddingTop: 16, borderTop: '1px solid #eee', color: '#999', fontSize: 13 }}>
        Propulsé par Haven
      </footer>
    </main>
  );
}
