import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { createAdminClient } from '../../lib/supabase/admin';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, StatusBadge, Empty } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { money } from '../../lib/ui/format';
import { PropertyThumb } from '../../components/property-thumb';
import { deleteProperty, togglePublish } from './actions';
import { STATUSES, TYPES } from './constants';

export const metadata: Metadata = { title: 'Propriétés — Haven' };

const BUCKET = 'haven-media';
const PAGE_SIZE = 20;

type Row = {
  tenant_id: string;
  id: string;
  address: string;
  city: string;
  type: string;
  status: string;
  transaction: string;
  price: number;
  surface: number | null;
  bedrooms: number | null;
  published: boolean;
  views: number;
  favorites: number;
};

const priceLabel = (p: Row) => `${money(Number(p.price))}${p.transaction === 'Location' ? ' /mois' : ''}`;

export default async function PropertiesPage({ searchParams }: PageProps<'/properties'>) {
  const sp = await searchParams;
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');

  const supabase = await createClient();

  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v ?? '').trim();
  const q = one(sp.q);
  const city = one(sp.city);
  const type = one(sp.type);
  const price = one(sp.price);
  const status = one(sp.status);
  const transaction = one(sp.transaction);
  const published = one(sp.published);
  const view = one(sp.view) === 'grid' ? 'grid' : 'table';
  const error = one(sp.error);

  const safeQ = q.replace(/[,()%*\\]/g, '').trim();
  const validType = TYPES.includes(type);
  const validStatus = STATUSES.includes(status);
  const validTxn = transaction === 'Vente' || transaction === 'Location';
  const validPub = published === 'true' || published === 'false';
  const validPrice = price === 'low' || price === 'mid' || price === 'high';
  const filtered = safeQ !== '' || city !== '' || validType || validPrice || validStatus || validTxn || validPub;

  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1);
  const from = (page - 1) * PAGE_SIZE;

  // RLS scopes everything to the current tenant. count:'exact' for pagination.
  let query = supabase
    .from('properties')
    .select('tenant_id, id, address, city, type, status, transaction, price, surface, bedrooms, published, views, favorites', {
      count: 'exact',
    })
    .order('city');
  if (safeQ) query = query.or(`address.ilike.%${safeQ}%,city.ilike.%${safeQ}%`);
  if (city) query = query.eq('city', city);
  if (validType) query = query.eq('type', type);
  if (validStatus) query = query.eq('status', status);
  if (validTxn) query = query.eq('transaction', transaction);
  if (validPub) query = query.eq('published', published === 'true');
  if (price === 'low') query = query.lt('price', 200000);
  else if (price === 'mid') query = query.gte('price', 200000).lt('price', 500000);
  else if (price === 'high') query = query.gte('price', 500000);
  const { data, count } = await query.range(from, from + PAGE_SIZE - 1);
  const properties = (data ?? []) as Row[];

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Distinct cities for the filter (RLS-scoped).
  const { data: cityRows } = await supabase.from('properties').select('city').order('city');
  const cities = [...new Set((cityRows ?? []).map((r) => (r as { city: string }).city))];

  // Real photo thumbnails via the service-role client (Storage RLS can't see the
  // user's auth.uid(); read access was already proven by the RLS query above).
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

  // Preserve active filters when building links (view toggle, pager, export).
  const baseParams = new URLSearchParams();
  if (q) baseParams.set('q', q);
  if (city) baseParams.set('city', city);
  if (validType) baseParams.set('type', type);
  if (validPrice) baseParams.set('price', price);
  if (validStatus) baseParams.set('status', status);
  if (validTxn) baseParams.set('transaction', transaction);
  if (validPub) baseParams.set('published', published);

  const withParams = (extra: Record<string, string>) => {
    const u = new URLSearchParams(baseParams);
    for (const [k, v] of Object.entries(extra)) if (v) u.set(k, v);
    const s = u.toString();
    return s ? `/properties?${s}` : '/properties';
  };
  const viewHref = (v: string) => withParams({ view: v === 'grid' ? 'grid' : '' });
  const pageHref = (p: number) => withParams({ view: view === 'grid' ? 'grid' : '', page: p > 1 ? String(p) : '' });

  // CSV export mirrors the filters the export route understands.
  const exportParams = new URLSearchParams();
  if (q) exportParams.set('q', q);
  if (validStatus) exportParams.set('status', status);
  if (validPub) exportParams.set('published', published);
  const exportHref = exportParams.toString() ? `/properties/export?${exportParams}` : '/properties/export';

  return (
    <AppShell active="properties" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Propriétés"
        desc="Gérez vos annonces et suivez leur performance."
        actions={
          <>
            <a className="btn" href={exportHref}>
              <Ico name="download" />
              Exporter CSV
            </a>
            <Link className="btn primary" href="/properties/new">
              <Ico name="plus" />
              Ajouter une propriété
            </Link>
          </>
        }
      />

      {error === 'publish' ? (
        <div className="notice" style={{ marginBottom: 16, color: '#c0262d' }}>
          <Ico name="shield" sm /> Impossible de publier : le statut doit être « Actif » ou « Sous contrat ».
        </div>
      ) : null}

      <section className="card">
        <form method="get" className="toolbar">
          <input type="hidden" name="view" value={view === 'grid' ? 'grid' : ''} />
          <div className="search-box">
            <Ico name="search" sm />
            <input name="q" defaultValue={q} placeholder="Rechercher une adresse..." aria-label="Rechercher un bien" />
          </div>
          <select name="city" defaultValue={city} aria-label="Ville">
            <option value="">Toutes les villes</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select name="type" defaultValue={validType ? type : ''} aria-label="Type de bien">
            <option value="">Tous les types</option>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select name="price" defaultValue={validPrice ? price : ''} aria-label="Prix">
            <option value="">Tous les prix</option>
            <option value="low">Moins de 200 k€</option>
            <option value="mid">200 k€ – 500 k€</option>
            <option value="high">500 k€ et +</option>
          </select>
          <select name="status" defaultValue={validStatus ? status : ''} aria-label="Statut">
            <option value="">Tous les statuts</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select name="transaction" defaultValue={validTxn ? transaction : ''} aria-label="Transaction">
            <option value="">Vente / location</option>
            <option value="Vente">Vente</option>
            <option value="Location">Location</option>
          </select>
          <select name="published" defaultValue={validPub ? published : ''} aria-label="Visibilité">
            <option value="">Visibilité</option>
            <option value="true">Publié</option>
            <option value="false">Non publié</option>
          </select>
          <button type="submit" className="btn">
            Filtrer
          </button>
          {filtered ? (
            <Link className="btn ghost" href="/properties">
              <Ico name="x" />
              Effacer
            </Link>
          ) : null}
          <div className="grow" />
          <div className="seg">
            <a className={`btn ${view !== 'grid' ? 'active' : ''}`} href={viewHref('table')}>
              <Ico name="list" />
              Liste
            </a>
            <a className={`btn ${view === 'grid' ? 'active' : ''}`} href={viewHref('grid')}>
              <Ico name="grid" />
              Cartes
            </a>
          </div>
        </form>

        <div id="prop-results">
          {properties.length === 0 ? (
            <Empty>{filtered ? 'Aucun bien ne correspond à ces filtres.' : 'Aucune propriété pour l’instant. Ajoutez la première.'}</Empty>
          ) : view === 'grid' ? (
            <div className="grid three" style={{ padding: 16 }}>
              {properties.map((p) => (
                <Link className="card property-card" href={`/properties/${p.id}`} key={p.id}>
                  <div className="house">
                    <PropertyThumb id={p.id} address={p.address} photo={thumb.get(p.id)} />
                  </div>
                  <div className="pad">
                    <div className="inline" style={{ justifyContent: 'space-between' }}>
                      <h2>{priceLabel(p)}</h2>
                      <StatusBadge value={p.status} />
                    </div>
                    <div className="inline v2-pub-line">
                      <span className={`badge ${p.published ? 'green' : 'gray'}`}>{p.published ? 'Publié' : 'Non publié'}</span>
                      <span className="small muted">{p.transaction}</span>
                    </div>
                    <strong>{p.address}</strong>
                    <div className="muted small">
                      {p.type} · {p.city}
                    </div>
                    <div className="inline muted small">
                      <Ico name="bed" sm /> {p.bedrooms ?? '—'} <Ico name="size" sm /> {p.surface != null ? `${p.surface} m²` : '—'}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {['Photo', 'Adresse', 'Prix', 'Ville', 'Statut', 'Publication', 'Vues', 'Favoris', 'Actions'].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {properties.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div className="thumb">
                          <PropertyThumb id={p.id} address={p.address} photo={thumb.get(p.id)} />
                        </div>
                      </td>
                      <td>
                        <Link className="strong" href={`/properties/${p.id}`}>
                          {p.address}
                        </Link>
                        <div className="muted tiny" style={{ marginTop: 4 }}>
                          {[p.type, p.surface != null ? `${p.surface} m²` : null, p.bedrooms != null ? `${p.bedrooms} ch.` : null, p.transaction]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </td>
                      <td className="strong mono">{priceLabel(p)}</td>
                      <td>{p.city}</td>
                      <td>
                        <StatusBadge value={p.status} />
                      </td>
                      <td>
                        <div className="inline">
                          <span className={`badge ${p.published ? 'green' : 'gray'}`}>{p.published ? 'Publié' : 'Non publié'}</span>
                          <form action={togglePublish}>
                            <input type="hidden" name="id" value={p.id} />
                            <input type="hidden" name="publish" value={String(!p.published)} />
                            <button type="submit" className="btn ghost">
                              {p.published ? 'Dépublier' : 'Publier'}
                            </button>
                          </form>
                        </div>
                      </td>
                      <td className="mono">{p.views}</td>
                      <td className="mono">
                        <span className="inline" style={{ gap: 5 }}>
                          <Ico name="heart" sm /> {p.favorites}
                        </span>
                      </td>
                      <td>
                        <div className="inline">
                          <Link className="btn ghost" href={`/properties/${p.id}/edit`}>
                            <Ico name="edit" sm />
                            Modifier
                          </Link>
                          <form action={deleteProperty}>
                            <input type="hidden" name="id" value={p.id} />
                            <button type="submit" className="btn ghost danger" title="Supprimer" aria-label="Supprimer">
                              <Ico name="trash" sm />
                            </button>
                          </form>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="table-foot">
          <span className="small muted">
            {total} bien(s){filtered ? ' · filtré' : ''}
          </span>
          {totalPages > 1 ? (
            <div className="inline">
              {page > 1 ? (
                <a className="btn ghost" href={pageHref(page - 1)}>
                  <Ico name="left" sm />
                </a>
              ) : null}
              <span className="small muted">
                Page {page} / {totalPages}
              </span>
              {page < totalPages ? (
                <a className="btn ghost" href={pageHref(page + 1)}>
                  <Ico name="chevron" sm />
                </a>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
    </AppShell>
  );
}
