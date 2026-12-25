import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { createAdminClient } from '../../lib/supabase/admin';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, StatusBadge, Empty, ErrorState, Pager } from '../../lib/ui/primitives';
import { SubmitButton } from '../../components/form-controls';
import { PropertyPhoto } from '../../components/property-photo';
import { RefreshButton } from '../../components/refresh-button';
import { Ico } from '../../lib/ui/icons';
import { money, surface } from '../../lib/ui/format';
import { getAgentLocale } from '../../lib/ui/locale';
import { PropertyThumb } from '../../components/property-thumb';
import { togglePublish } from './actions';
import { STATUSES, TYPES } from './constants';
import { PropertiesToolbar } from './properties-toolbar';
import { getAgentMls } from '../../lib/mls/agent';
import { isMlsId } from '../../lib/mls/convert';
import { MlsTabs } from './mls/ui';
import { listThumbs } from '../vitrine/[tenant]/listing-photos';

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

const priceLabel = (p: Row, currency: string) =>
  `${money(Number(p.price), currency)}${p.transaction === 'Location' ? ' /mois' : ''}`;

export default async function PropertiesPage({ searchParams }: PageProps<'/properties'>) {
  const sp = await searchParams;
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');

  const supabase = await createClient();
  const mls = await getAgentMls();
  const { currency, unit } = await getAgentLocale();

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
  const { data, count, error: failure } = await query.range(from, from + PAGE_SIZE - 1);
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

  // Listings synchronised from an MLS: photos and provenance come with them.
  const synced = properties.filter((p) => isMlsId(p.id));
  if (synced.length) for (const [id, url] of await listThumbs(createAdminClient(), synced[0].tenant_id, synced.map((p) => p.id))) thumb.set(id, url);
  const demo = new Set(synced.length ? ((await supabase.from('properties').select('id').eq('source', 'demo').in('id', synced.map((p) => p.id))).data ?? []).map((p) => p.id) : []);
  const origin = (p: Row) => (isMlsId(p.id) ? <span className="badge purple">{demo.has(p.id) ? 'MLS · Démonstration' : 'MLS'}</span> : null);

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

      <MlsTabs agent={mls} tab="own" />

      {error === 'mls' ? (
        <div className="form-msg error" role="alert">
          <Ico name="shield" sm /> Votre licence MLS ne permet pas de publier cette annonce sur votre site.
        </div>
      ) : null}
      {error === 'publish' ? (
        <div className="form-msg error" role="alert">
          <Ico name="shield" sm /> Impossible de publier : le statut doit être « Actif » ou « Sous contrat ».
        </div>
      ) : null}

      <section className="card">
        <PropertiesToolbar
          q={q}
          city={city}
          cities={cities}
          price={validPrice ? price : ''}
          type={validType ? type : ''}
          status={validStatus ? status : ''}
          transaction={validTxn ? transaction : ''}
          published={validPub ? published : ''}
          view={view === 'grid' ? 'grid' : 'table'}
          tableHref={viewHref('table')}
          gridHref={viewHref('grid')}
          filtered={filtered}
          currency={currency}
        />

        <div id="prop-results">
          {failure ? (
            <ErrorState action={<RefreshButton />}>Vos propriétés n’ont pas pu être chargées. Réessayez.</ErrorState>
          ) : properties.length === 0 ? (
            <Empty
              action={
                filtered ? (
                  <Link className="btn" href="/properties">
                    Effacer les filtres
                  </Link>
                ) : (
                  <Link className="btn primary" href="/properties/new">
                    Ajouter une propriété
                  </Link>
                )
              }
            >
              {filtered ? 'Aucun bien ne correspond à ces filtres.' : 'Aucune propriété pour l’instant. Ajoutez la première.'}
            </Empty>
          ) : view === 'grid' ? (
            <div className="property-grid">
              {properties.map((p) => (
                <Link className="card property-card" href={`/properties/${p.id}`} key={p.id}>
                  <PropertyPhoto id={p.id}>
                    <div className="house">
                      <PropertyThumb id={p.id} address={p.address} photo={thumb.get(p.id)} />
                      <StatusBadge value={p.status} />
                    </div>
                  </PropertyPhoto>
                  <div className="pad">
                    <h2>{priceLabel(p, currency)}</h2>
                    <div className="inline v2-pub-line">
                      <span className={`badge ${p.published ? 'green' : 'gray'}`}>{p.published ? 'Publié' : 'Non publié'}</span>
                      {origin(p)}
                      <span className="small muted">{p.transaction}</span>
                    </div>
                    <strong>{p.address}</strong>
                    <div className="muted small">
                      {p.type} · {p.city}
                    </div>
                    <div className="inline muted small">
                      <Ico name="bed" sm /> {p.bedrooms ?? '—'} <Ico name="size" sm /> {surface(p.surface, unit)}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="table-wrap">
              <table className="rows">
                <thead>
                  <tr>
                    {['Photo', 'Adresse', 'Prix', 'Ville', 'Statut', 'Publication', 'Vues', 'Favoris', ''].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {properties.map((p) => (
                    <tr key={p.id}>
                      <td className="cell-photo">
                        <PropertyPhoto id={p.id}>
                          <div className="thumb">
                            <PropertyThumb id={p.id} address={p.address} photo={thumb.get(p.id)} />
                          </div>
                        </PropertyPhoto>
                      </td>
                      <td className="cell-main">
                        <Link className="strong row-link" href={`/properties/${p.id}`}>
                          {p.address}
                        </Link>
                        <div className="muted tiny" style={{ marginTop: 4 }}>
                          {[p.type, p.surface != null ? surface(p.surface, unit) : null, p.bedrooms != null ? `${p.bedrooms} ch.` : null, p.transaction]
                            .filter(Boolean)
                            .join(' · ')}{' '}
                          {origin(p)}
                        </div>
                      </td>
                      <td data-label="Prix" className="strong mono">{priceLabel(p, currency)}</td>
                      <td data-label="Ville">{p.city}</td>
                      <td data-label="Statut">
                        <StatusBadge value={p.status} />
                      </td>
                      <td data-label="Publication" className="cell-pub">
                        <span className={`badge ${p.published ? 'green' : 'gray'}`}>{p.published ? 'Publié' : 'Non publié'}</span>
                        <div className="v2-pub-line">
                          <form action={togglePublish}>
                            <input type="hidden" name="id" value={p.id} />
                            <input type="hidden" name="publish" value={String(!p.published)} />
                            <SubmitButton icon={p.published ? 'eye' : 'globe'} className="btn ghost">
                              {p.published ? 'Dépublier' : 'Publier'}
                            </SubmitButton>
                          </form>
                        </div>
                      </td>
                      <td data-label="Vues" className="mono">{p.views}</td>
                      <td data-label="Favoris" className="mono">
                        <span className="inline" style={{ gap: 5 }}>
                          <Ico name="heart" sm /> {p.favorites}
                        </span>
                      </td>
                      <td className="cell-go">
                        <Link className="btn" href={`/properties/${p.id}`} aria-label={`Détail de ${p.address}`}>
                          Détail
                          <Ico name="chevron" sm />
                        </Link>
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
          <Pager page={page} totalPages={totalPages} href={pageHref} />
        </div>
      </section>
    </AppShell>
  );
}
