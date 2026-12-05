import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { createAdminClient } from '../../lib/supabase/admin';
import { Nav } from '../../components/nav';
import { deleteProperty, togglePublish } from './actions';
import { PropertyForm } from './property-form';

export const metadata: Metadata = { title: 'Propriétés — Haven' };

const BUCKET = 'haven-media';

type Row = {
  tenant_id: string;
  id: string;
  address: string;
  city: string;
  status: string;
  transaction: string;
  price: number;
  surface: number | null;
  bedrooms: number | null;
  published: boolean;
};

const STATUSES = ['Actif', 'Sous contrat', 'Brouillon', 'Vendu', 'Loué', 'Archivé'];

const PAGE_SIZE = 20;

export default async function PropertiesPage({ searchParams }: PageProps<'/properties'>) {
  const { error, q: qParam, status: statusParam, published: publishedParam, page: pageParam } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect('/auth/login');
  }

  const q = (Array.isArray(qParam) ? qParam[0] : qParam ?? '').trim();
  const status = Array.isArray(statusParam) ? statusParam[0] : statusParam ?? '';
  const published = Array.isArray(publishedParam) ? publishedParam[0] : publishedParam ?? '';
  // Strip characters that would break the PostgREST or() filter syntax; RLS
  // still constrains everything to the user's tenant regardless.
  const safeQ = q.replace(/[,()%*\\]/g, '').trim();
  const filtered =
    safeQ !== '' || (status !== '' && STATUSES.includes(status)) || published === 'true' || published === 'false';

  // Carry the active filters into the CSV export so it matches the view.
  const exportParams = new URLSearchParams();
  if (q) exportParams.set('q', q);
  if (status && STATUSES.includes(status)) exportParams.set('status', status);
  if (published === 'true' || published === 'false') exportParams.set('published', published);
  const exportQs = exportParams.toString();
  const exportHref = exportQs ? `/properties/export?${exportQs}` : '/properties/export';

  const page = Math.max(1, Number.parseInt(Array.isArray(pageParam) ? pageParam[0] : pageParam ?? '', 10) || 1);
  const from = (page - 1) * PAGE_SIZE;

  // RLS restricts this to the current user's tenant automatically. `count:
  // 'exact'` returns the total matching rows so we can paginate with range().
  let query = supabase
    .from('properties')
    .select('tenant_id, id, address, city, status, transaction, price, surface, bedrooms, published', {
      count: 'exact',
    })
    .order('city');
  if (safeQ) query = query.or(`address.ilike.%${safeQ}%,city.ilike.%${safeQ}%`);
  if (status && STATUSES.includes(status)) query = query.eq('status', status);
  if (published === 'true' || published === 'false') query = query.eq('published', published === 'true');
  const { data, count } = await query.range(from, from + PAGE_SIZE - 1);
  const properties = (data ?? []) as Row[];

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (p: number) => {
    const sp = new URLSearchParams(exportParams);
    if (p > 1) sp.set('page', String(p));
    const qs = sp.toString();
    return qs ? `/properties?${qs}` : '/properties';
  };

  // First photo per property for a thumbnail. Storage RLS can't see the user's
  // auth.uid(), so use the service-role client; read access to these properties
  // was already established by the RLS-scoped query above.
  const thumb = new Map<string, string>();
  if (properties.length > 0) {
    const admin = createAdminClient();
    const found = await Promise.all(
      properties.map(async (p) => {
        const { data: files } = await admin.storage
          .from(BUCKET)
          .list(`${p.tenant_id}/properties/${p.id}`, { limit: 1, sortBy: { column: 'name', order: 'asc' } });
        const file = (files ?? []).find((f) => f.id !== null);
        return file ? { id: p.id, path: `${p.tenant_id}/properties/${p.id}/${file.name}` } : null;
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

  const cell: React.CSSProperties = { padding: '6px 10px', borderBottom: '1px solid #eee', textAlign: 'left' };
  const btn: React.CSSProperties = { padding: '4px 8px', cursor: 'pointer' };
  const control: React.CSSProperties = { padding: 8 };

  return (
    <main style={{ maxWidth: 820, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <h1 style={{ marginTop: 0 }}>Propriétés</h1>

      {error === 'publish' && (
        <p style={{ color: '#c0262d' }}>
          Impossible de publier : le statut doit être « Actif » ou « Sous contrat ».
        </p>
      )}

      <form method="get" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
        <input name="q" defaultValue={q} placeholder="Adresse ou ville…" style={control} />
        <select name="status" defaultValue={status} style={control}>
          <option value="">Tous les statuts</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select name="published" defaultValue={published} style={control}>
          <option value="">Publiée ou non</option>
          <option value="true">Publiées</option>
          <option value="false">Non publiées</option>
        </select>
        <button type="submit" style={{ padding: '8px 12px' }}>
          Filtrer
        </button>
        {filtered ? <Link href="/properties">Réinitialiser</Link> : null}
        {properties.length > 0 ? (
          <a href={exportHref} style={{ marginLeft: 'auto' }}>
            Exporter CSV
          </a>
        ) : null}
      </form>

      {properties.length === 0 ? (
        <p>{filtered ? 'Aucune propriété ne correspond au filtre.' : 'Aucune propriété pour l’instant. Ajoute la première ci-dessous.'}</p>
      ) : (
        <table style={{ borderCollapse: 'collapse', width: '100%', marginBottom: 24 }}>
          <thead>
            <tr>
              <th style={cell}>Photo</th>
              <th style={cell}>Adresse</th>
              <th style={cell}>Ville</th>
              <th style={cell}>Transaction</th>
              <th style={cell}>Statut</th>
              <th style={cell}>Prix</th>
              <th style={cell}>Surface</th>
              <th style={cell}>Ch.</th>
              <th style={cell}>Publié</th>
              <th style={cell}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {properties.map((p) => (
              <tr key={p.id}>
                <td style={cell}>
                  {thumb.has(p.id) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumb.get(p.id)}
                      alt=""
                      style={{ width: 56, height: 42, objectFit: 'cover', borderRadius: 4, display: 'block' }}
                    />
                  ) : (
                    <span style={{ color: '#bbb' }}>—</span>
                  )}
                </td>
                <td style={cell}>
                  <Link href={`/properties/${p.id}`}>{p.address}</Link>
                </td>
                <td style={cell}>{p.city}</td>
                <td style={cell}>{p.transaction}</td>
                <td style={cell}>{p.status}</td>
                <td style={cell}>{Number(p.price).toLocaleString('fr-FR')} €</td>
                <td style={cell}>{p.surface != null ? `${p.surface} m²` : '—'}</td>
                <td style={cell}>{p.bedrooms != null ? p.bedrooms : '—'}</td>
                <td style={cell}>{p.published ? 'Oui' : 'Non'}</td>
                <td style={cell}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Link href={`/properties/${p.id}/edit`} style={btn}>
                      Modifier
                    </Link>
                    <form action={togglePublish}>
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="publish" value={String(!p.published)} />
                      <button type="submit" style={btn}>
                        {p.published ? 'Dépublier' : 'Publier'}
                      </button>
                    </form>
                    <form action={deleteProperty}>
                      <input type="hidden" name="id" value={p.id} />
                      <button type="submit" style={{ ...btn, color: '#c0262d' }}>
                        Supprimer
                      </button>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {totalPages > 1 ? (
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', margin: '0 0 24px' }}>
          {page > 1 ? <Link href={pageHref(page - 1)}>← Précédent</Link> : <span style={{ color: '#bbb' }}>← Précédent</span>}
          <span style={{ color: '#555' }}>
            Page {page} sur {totalPages} · {total} au total
          </span>
          {page < totalPages ? (
            <Link href={pageHref(page + 1)}>Suivant →</Link>
          ) : (
            <span style={{ color: '#bbb' }}>Suivant →</span>
          )}
        </div>
      ) : null}

      <h2 style={{ fontSize: 18 }}>Ajouter une propriété</h2>
      <PropertyForm />
    </main>
  );
}
