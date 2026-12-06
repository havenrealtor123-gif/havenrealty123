import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { createClient } from '../../../lib/supabase/server';
import { createAdminClient } from '../../../lib/supabase/admin';
import { submitContact } from './actions';

type SiteMeta = {
  name: string;
  title: string;
  tagline: string;
  bio: string;
  accent: string;
  seoTitle: string;
  seoDescription: string;
  contact: boolean;
  visits: boolean;
  sellers: boolean;
  showPhone: boolean;
  showEmail: boolean;
  phone: string;
  email: string;
};

export async function generateMetadata({ params }: PageProps<'/vitrine/[tenant]'>): Promise<Metadata> {
  const { tenant } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc('haven_public_site_meta', { target: tenant });
  const meta = (data ?? null) as SiteMeta | null;
  if (!meta) return { title: 'Nos biens — Haven' };
  return {
    title: meta.seoTitle.trim() || `${meta.title} — Nos biens`,
    description: meta.seoDescription.trim() || undefined,
  };
}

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
export default async function VitrinePage({ params, searchParams }: PageProps<'/vitrine/[tenant]'>) {
  const { tenant } = await params;
  const { sent, error, bien } = await searchParams;

  const supabase = await createClient();

  const { data: name } = await supabase.rpc('haven_public_tenant', { target: tenant });
  if (!name) {
    notFound();
  }
  const tenantName = name as string;

  // Site identity + options (null when the owner disabled the storefront).
  const { data: metaData } = await supabase.rpc('haven_public_site_meta', { target: tenant });
  const meta = (metaData ?? null) as SiteMeta | null;

  if (!meta) {
    return (
      <main style={{ maxWidth: 640, margin: '0 auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
        <h1 style={{ marginBottom: 8 }}>{tenantName}</h1>
        <p style={{ color: '#666' }}>Ce site est actuellement désactivé. Revenez bientôt.</p>
      </main>
    );
  }

  const accent = meta.accent || '#3568e8';
  const heading = meta.title.trim() || tenantName;
  const KINDS = ['Contact', ...(meta.visits ? ['Visite'] : []), ...(meta.sellers ? ['Vente / estimation'] : [])];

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
  const field: React.CSSProperties = { padding: 10, border: '1px solid #ccc', borderRadius: 6, font: 'inherit' };

  const sentOk = (Array.isArray(sent) ? sent[0] : sent) === '1';
  const errCode = Array.isArray(error) ? error[0] : error;

  // A property preselected from a card's "Contacter" button (only if it is one
  // of the published listings). When set, the form defaults to a visit request.
  const bienId = Array.isArray(bien) ? bien[0] : bien ?? '';
  const preselect = properties.find((p) => p.id === bienId)?.id ?? '';

  return (
    <main style={{ maxWidth: 1000, margin: '0 auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <header style={{ padding: '24px 0 8px', borderTop: `4px solid ${accent}` }}>
        <h1 style={{ margin: '12px 0 0' }}>{heading}</h1>
        <p style={{ color: '#444', marginTop: 4, fontSize: 18 }}>{meta.tagline.trim() || 'Nos biens disponibles'}</p>
        {meta.bio.trim() ? <p style={{ color: '#666', marginTop: 8, maxWidth: 640 }}>{meta.bio}</p> : null}
        {meta.phone || meta.email ? (
          <p style={{ marginTop: 8, fontSize: 14, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            {meta.phone ? (
              <a href={`tel:${meta.phone.replace(/\s+/g, '')}`} style={{ color: accent, textDecoration: 'none' }}>
                ☎ {meta.phone}
              </a>
            ) : null}
            {meta.email ? (
              <a href={`mailto:${meta.email}`} style={{ color: accent, textDecoration: 'none' }}>
                ✉ {meta.email}
              </a>
            ) : null}
          </p>
        ) : null}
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
                {meta.contact ? (
                  <a
                    href={`/vitrine/${tenant}?bien=${encodeURIComponent(p.id)}#contact`}
                    style={{
                      display: 'inline-block',
                      marginTop: 10,
                      padding: '6px 12px',
                      border: `1px solid ${accent}`,
                      borderRadius: 6,
                      textDecoration: 'none',
                      color: accent,
                    }}
                  >
                    Contacter
                  </a>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}

      {meta.contact ? (
      <section id="contact" style={{ marginTop: 40, paddingTop: 24, borderTop: '1px solid #eee' }}>
        <h2 style={{ marginTop: 0 }}>Nous contacter</h2>

        {sentOk ? (
          <p
            style={{
              background: '#ecfdf3',
              border: '1px solid #abefc6',
              color: '#067647',
              padding: 12,
              borderRadius: 8,
            }}
          >
            Merci, votre message a bien été envoyé. L’agence vous recontactera rapidement.
          </p>
        ) : null}
        {errCode === 'champs' ? (
          <p style={{ color: '#c0262d' }}>Merci d’indiquer votre nom, un email valide et un message.</p>
        ) : null}
        {errCode === '1' ? (
          <p style={{ color: '#c0262d' }}>Une erreur est survenue. Vérifiez vos informations et réessayez.</p>
        ) : null}

        <form action={submitContact} style={{ display: 'grid', gap: 10, maxWidth: 520 }}>
          <input type="hidden" name="tenant" value={tenant} />
          {/* Honeypot: hidden from real users, bots tend to fill it. */}
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }}
          />
          <input name="name" placeholder="Votre nom" required style={field} />
          <input name="email" type="email" placeholder="Votre email" required style={field} />
          <input name="phone" placeholder="Votre téléphone (facultatif)" style={field} />
          <select name="kind" defaultValue={preselect ? 'Visite' : 'Contact'} style={field}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          {properties.length > 0 ? (
            <select name="property" defaultValue={preselect} style={field}>
              <option value="">Demande générale (aucun bien précis)</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.address} — {p.city}
                </option>
              ))}
            </select>
          ) : null}
          <textarea name="message" placeholder="Votre message" required rows={4} maxLength={2000} style={field} />
          <button
            type="submit"
            style={{
              padding: '10px 16px',
              cursor: 'pointer',
              justifySelf: 'start',
              background: accent,
              color: '#fff',
              border: 0,
              borderRadius: 6,
            }}
          >
            Envoyer
          </button>
        </form>
      </section>
      ) : null}

      <footer style={{ marginTop: 32, paddingTop: 16, borderTop: '1px solid #eee', color: '#999', fontSize: 13 }}>
        Propulsé par Haven
      </footer>
    </main>
  );
}
