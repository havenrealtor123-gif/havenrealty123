import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../lib/supabase/server';
import { createAdminClient } from '../../../lib/supabase/admin';
import { AppShell } from '../../../components/app-shell';
import { getShellData } from '../../../lib/ui/shell-data';
import { PageHead, Card, StatusBadge, Empty, Chart } from '../../../lib/ui/primitives';
import { Ico } from '../../../lib/ui/icons';
import { money, dateFmt, surface, todayKey } from '../../../lib/ui/format';
import { getAgentLocale } from '../../../lib/ui/locale';
import { deleteProperty, togglePublish } from '../actions';
import { PropertyGallery } from '../property-gallery';
import { PropertyStatusSelect } from '../property-status-select';
import { ScheduleVisit } from './schedule-visit';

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
  views: number;
  favorites: number;
  history: { text: string; at: string }[] | null;
};

export default async function PropertyDetailPage({ params }: PageProps<'/properties/[id]'>) {
  const { id } = await params;

  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  const supabase = await createClient();

  const { data } = await supabase
    .from('properties')
    .select(
      'tenant_id, id, address, city, state, zip, type, transaction, status, price, surface, bedrooms, baths, description, published, views, favorites, history',
    )
    .eq('id', id)
    .maybeSingle();
  if (!data) notFound();
  const p = data as Property;
  const { currency, unit } = await getAgentLocale();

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
  const { data: leadData } = await supabase.from('leads').select('id, name').order('name');
  const leads = (leadData ?? []) as { id: string; name: string }[];
  const leadName = new Map(leads.map((l) => [l.id, l.name]));

  const priceLabel = `${money(Number(p.price), currency)}${p.transaction === 'Location' ? ' /mois' : ''}`;
  const facts: [string, string][] = [
    ['Type', p.type],
    ['Transaction', p.transaction],
    ['Statut', p.status],
    ['Surface', surface(p.surface, unit)],
    ['Chambres', p.bedrooms != null ? String(p.bedrooms) : '—'],
    ['Salles de bain', p.baths != null ? String(p.baths) : '—'],
    ['Ville', p.city],
    ['Code postal', p.zip || '—'],
    ['État / région', p.state || '—'],
    ['Référence', p.id.slice(0, 8).toUpperCase()],
  ];

  // "Performance de l'annonce": real engagement counters + an indicative 6-period
  // trend derived from views (demo, like the prototype, until view tracking lands).
  const perfStats: [string, number][] = [
    ['Vues', p.views],
    ['Favoris', p.favorites],
    ['Demandes', inquiries.length],
  ];
  const perfChart = [0.08, 0.12, 0.17, 0.15, 0.21, 0.27].map((f) => Math.round(p.views * f));
  const perfLabels = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];

  // Activity journal (most recent first), appended by the server actions.
  const history = (Array.isArray(p.history) ? p.history : []).slice().reverse();
  const publicHref = `/vitrine/${p.tenant_id}?bien=${encodeURIComponent(p.id)}`;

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
            <ScheduleVisit leads={leads} address={p.address} defaultDate={todayKey()} />
          </>
        }
      />

      <div className="grid two">
        <div className="stack">
          <section className="card pad">
            <PropertyGallery id={p.id} address={p.address} photos={photos} />
            <div className="inline" style={{ justifyContent: 'space-between', margin: '15px 0 4px' }}>
              <h1>{priceLabel}</h1>
              <StatusBadge value={p.status} />
            </div>
            <div className="inline muted small">
              <Ico name="bed" sm /> {p.bedrooms ?? '—'} chambres <Ico name="bath" sm /> {p.baths ?? '—'} bains{' '}
              <Ico name="size" sm /> {surface(p.surface, unit)}
            </div>
            <hr className="divider" />
            <h2 style={{ fontSize: 18 }}>Description</h2>
            <p className="muted" style={{ marginTop: 9, whiteSpace: 'pre-wrap' }}>
              {p.description || 'Aucune description pour l’instant.'}
            </p>
          </section>

          <Card title="Historique">
            {history.length === 0 ? (
              <Empty>Aucune activité enregistrée.</Empty>
            ) : (
              <div className="timeline">
                {history.map((h, i) => (
                  <div key={i}>
                    <strong>{h.text}</strong>
                    <p className="tiny muted">{dateFmt(h.at.slice(0, 10))} · Journal de la propriété</p>
                  </div>
                ))}
              </div>
            )}
          </Card>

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
          <Card title="Performance de l’annonce">
            <div className="stats-strip">
              {perfStats.map(([k, v]) => (
                <div className="stat" key={k}>
                  <span className="small muted">{k}</span>
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
            <p className="small muted" style={{ margin: '14px 0 2px' }}>
              Historique indicatif sur 6 périodes
            </p>
            <Chart values={perfChart} labels={perfLabels} kind="bar" />
          </Card>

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

          <Card title="Publication sur mon site">
            <div className="inline" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
              <span className={`badge ${p.published ? 'green' : 'gray'}`}>{p.published ? 'Publié' : 'Non publié'}</span>
              <span className="muted small">{p.transaction}</span>
            </div>
            <p className="small muted" style={{ marginBottom: 14 }}>
              {p.published
                ? 'Ce bien est visible sur le catalogue public lorsque le site est activé.'
                : 'Ce bien reste privé jusqu’à sa publication.'}
            </p>
            <form action={togglePublish}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="publish" value={String(!p.published)} />
              <button type="submit" className={`btn block ${p.published ? '' : 'primary'}`}>
                <Ico name={p.published ? 'eye' : 'globe'} />
                {p.published ? 'Dépublier' : 'Publier'}
              </button>
            </form>
            {p.published ? (
              <div style={{ marginTop: 8 }}>
                <a className="btn block" href={publicHref} target="_blank" rel="noopener noreferrer">
                  <Ico name="external" />
                  Voir l’annonce publique
                </a>
              </div>
            ) : null}
            <p className="tiny muted" style={{ marginTop: 10 }}>
              Seuls les biens « Actif » ou « Sous contrat » peuvent être publiés.
            </p>
          </Card>

          <Card title="Gestion du bien">
            <div className="form-field">
              <label htmlFor="prop-status">Statut commercial</label>
              <PropertyStatusSelect id={p.id} status={p.status} />
            </div>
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
