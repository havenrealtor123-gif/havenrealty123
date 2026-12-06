import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../lib/supabase/server';
import { createAdminClient } from '../../../lib/supabase/admin';
import { AppShell } from '../../../components/app-shell';
import { getShellData } from '../../../lib/ui/shell-data';
import { PageHead, Card, StatusBadge, Empty } from '../../../lib/ui/primitives';
import { Ico } from '../../../lib/ui/icons';
import { money, dateFmt } from '../../../lib/ui/format';
import { PropertyThumb } from '../../../components/property-thumb';
import { deleteProperty, togglePublish } from '../actions';

export const metadata: Metadata = { title: 'Fiche propriété — Haven' };

const BUCKET = 'haven-media';

type Property = {
  tenant_id: string;
  id: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  type: string;
  transaction: string;
  status: string;
  price: number;
  surface: number | null;
  bedrooms: number | null;
  baths: number | null;
  description: string;
  published: boolean;
};

export default async function PropertyDetailPage({ params }: PageProps<'/properties/[id]'>) {
  const { id } = await params;

  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  const supabase = await createClient();

  const { data } = await supabase
    .from('properties')
    .select('tenant_id, id, address, city, state, zip, type, transaction, status, price, surface, bedrooms, baths, description, published')
    .eq('id', id)
    .maybeSingle();
  if (!data) notFound();
  const p = data as Property;

  // Photos (service-role client; read access proven by the RLS query above).
  const admin = createAdminClient();
  const prefix = `${p.tenant_id}/properties/${id}`;
  const { data: files } = await admin.storage.from(BUCKET).list(prefix, { limit: 100, sortBy: { column: 'name', order: 'asc' } });
  const paths = (files ?? []).filter((f) => f.id !== null).map((f) => `${prefix}/${f.name}`);
  let photos: string[] = [];
  if (paths.length > 0) {
    const { data: signed } = await admin.storage.from(BUCKET).createSignedUrls(paths, 3600);
    photos = (signed ?? []).map((s) => s.signedUrl).filter((u): u is string => Boolean(u));
  }

  const { data: inqData } = await supabase
    .from('inquiries')
    .select('id, kind, message, created_at, lead_id')
    .eq('property_id', id)
    .order('created_at', { ascending: false });
  const inquiries = (inqData ?? []) as { id: string; kind: string; message: string; created_at: string; lead_id: string }[];
  const { data: leadData } = await supabase.from('leads').select('id, name');
  const leadName = new Map(((leadData ?? []) as { id: string; name: string }[]).map((l) => [l.id, l.name]));

  const priceLabel = `${money(Number(p.price))}${p.transaction === 'Location' ? ' /mois' : ''}`;
  const facts: [string, string][] = [
    ['Type', p.type],
    ['Transaction', p.transaction],
    ['Statut', p.status],
    ['Surface', p.surface != null ? `${p.surface} m²` : '—'],
    ['Chambres', p.bedrooms != null ? String(p.bedrooms) : '—'],
    ['Salles de bain', p.baths != null ? String(p.baths) : '—'],
    ['Ville', p.city],
    ['Code postal', p.zip || '—'],
    ['État / région', p.state || '—'],
    ['Référence', p.id.slice(0, 8).toUpperCase()],
  ];

  return (
    <AppShell active="properties" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title={p.address}
        desc={`${p.city} · ${p.transaction}${p.published ? ' · publiée' : ''}`}
        actions={
          <>
            <Link className="btn" href="/properties">
              <Ico name="left" />
              Retour
            </Link>
            <Link className="btn" href={`/properties/${p.id}/edit`}>
              <Ico name="edit" />
              Modifier
            </Link>
            <Link className="btn primary" href="/appointments/new">
              <Ico name="calendar" />
              Planifier une visite
            </Link>
          </>
        }
      />

      <div className="grid two">
        <div className="stack">
          <section className="card pad">
            <div className="gallery">
              <div className="house">
                <PropertyThumb id={p.id} address={p.address} photo={photos[0]} />
              </div>
              {photos.length > 1 ? (
                <div className="gallery-side">
                  {photos.slice(1, 3).map((url) => (
                    <div className="house" key={url}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt={p.address} />
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="inline" style={{ justifyContent: 'space-between', margin: '12px 0 4px' }}>
              <h1>{priceLabel}</h1>
              <StatusBadge value={p.status} />
            </div>
            <div className="inline muted small">
              <Ico name="bed" sm /> {p.bedrooms ?? '—'} chambres <Ico name="size" sm /> {p.surface != null ? `${p.surface} m²` : '—'}
            </div>
            <hr className="divider" />
            <h2 style={{ fontSize: 18 }}>Description</h2>
            <p className="muted" style={{ marginTop: 9, whiteSpace: 'pre-wrap' }}>
              {p.description || 'Aucune description pour l’instant.'}
            </p>
          </section>

          <Card
            title="Demandes liées"
            sub={`${inquiries.length} demande(s)`}
            action={
              <Link className="btn ghost" href={`/inquiries?property=${p.id}`}>
                <Ico name="plus" />
                Demande
              </Link>
            }
          >
            {inquiries.length === 0 ? (
              <Empty>Aucune demande liée à ce bien.</Empty>
            ) : (
              inquiries.map((i) => (
                <Link className="list-row" href={`/inquiries/${i.id}/edit`} key={i.id}>
                  <span className="kpi-icon">
                    <Ico name="mail" sm />
                  </span>
                  <div className="grow">
                    <div className="strong">{i.kind}</div>
                    <div className="small muted">
                      {leadName.get(i.lead_id) ?? '—'} · {dateFmt(i.created_at)}
                    </div>
                  </div>
                </Link>
              ))
            )}
          </Card>
        </div>

        <div className="stack" style={{ alignContent: 'start' }}>
          <Card title="Caractéristiques">
            <dl className="facts">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card title="Publication" sub="Distincte du statut commercial.">
            <div className="inline" style={{ justifyContent: 'space-between' }}>
              <span className={`badge ${p.published ? 'green' : 'gray'}`}>{p.published ? 'Publié sur votre site' : 'Non publié'}</span>
              <form action={togglePublish}>
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="publish" value={String(!p.published)} />
                <button type="submit" className="btn">
                  {p.published ? 'Dépublier' : 'Publier'}
                </button>
              </form>
            </div>
            <p className="tiny muted" style={{ marginTop: 10 }}>
              Seuls les biens « Actif » ou « Sous contrat » peuvent être publiés.
            </p>
          </Card>

          <Card title="Gestion du bien">
            <Link className="btn block" href={`/properties/${p.id}/edit`}>
              <Ico name="edit" />
              Modifier / gérer les photos
            </Link>
            <hr className="divider" />
            <form action={deleteProperty}>
              <input type="hidden" name="id" value={p.id} />
              <button type="submit" className="btn danger block">
                <Ico name="trash" />
                Supprimer la propriété
              </button>
            </form>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
