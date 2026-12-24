import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../lib/supabase/server';
import { createAdminClient } from '../../../lib/supabase/admin';
import { AppShell } from '../../../components/app-shell';
import { getShellData } from '../../../lib/ui/shell-data';
import { ConfirmForm, SubmitButton } from '../../../components/form-controls';
import { PageHead, Card, StatusBadge, Empty, Bars } from '../../../lib/ui/primitives';
import { Ico } from '../../../lib/ui/icons';
import { money, dateFmt, surface, todayKey } from '../../../lib/ui/format';
import { getAgentLocale } from '../../../lib/ui/locale';
import { deleteProperty, togglePublish } from '../actions';
import { PropertyGallery } from '../property-gallery';
import { PropertyStatusSelect } from '../property-status-select';
import { ScheduleVisit } from './schedule-visit';
import { featureLabels } from '../../../core/listing-search';
import { isMlsId } from '../../../lib/mls/convert';
import { noticesFor } from '../../../lib/mls/market';
import { listPhotos } from '../../vitrine/[tenant]/listing-photos';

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
  features: string[];
};

export default async function PropertyDetailPage({ params }: PageProps<'/properties/[id]'>) {
  const { id } = await params;

  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  const supabase = await createClient();

  const { data } = await supabase
    .from('properties')
    .select(
      'tenant_id, id, address, city, state, zip, type, transaction, status, price, surface, bedrooms, baths, description, published, views, favorites, history, features',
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

  // A listing synchronised from the MLS is changed there; here it can only be read and published.
  const synced = isMlsId(p.id);
  const notice = synced ? (await noticesFor(admin, p.tenant_id, [p.id])).get(p.id) : undefined;
  let publishable = true;
  if (synced) {
    photos = await listPhotos(admin, p.tenant_id, p.id);
    const { data: row } = await supabase.from('properties').select('mls_connection_id').eq('id', id).maybeSingle();
    publishable = (await supabase.rpc('haven_mls_publishable', { connection: row?.mls_connection_id })).data === true;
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
    ...(p.features?.length ? [['Équipements', featureLabels(p.features).join(', ')] as [string, string]] : []),
    ['Ville', p.city],
    ['Code postal', p.zip || '—'],
    ['État / région', p.state || '—'],
    ['Référence', p.id.slice(0, 8).toUpperCase()],
  ];

  // "Performance de l'annonce": engagement counters, and the inquiries really
  // received in each of the last six months.
  const perfStats: [string, number][] = [
    ['Vues', p.views],
    ['Favoris', p.favorites],
    ['Demandes', inquiries.length],
  ];
  const today = new Date();
  const months = Array.from({ length: 6 }, (_, i) => new Date(today.getFullYear(), today.getMonth() - 5 + i, 1));
  const perfLabels = months.map((m) => m.toLocaleDateString('fr-FR', { month: 'short' }));
  const perfChart = months.map(
    (m) => inquiries.filter((i) => i.created_at.slice(0, 7) === `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`).length,
  );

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
            {synced ? null : (
              <Link className="btn" href={`/properties/${p.id}/edit`}>
                <Ico name="edit" />
                Modifier
              </Link>
            )}
            <ScheduleVisit leads={leads} address={p.address} defaultDate={todayKey()} />
          </>
        }
      />

      <div className="grid two">
        <div className="stack">
          <section className="card pad">
            <PropertyGallery id={p.id} address={p.address} photos={photos} />
            <div className="price-line">
              <div className="figure">{priceLabel}</div>
              <StatusBadge value={p.status} />
            </div>
            <ul className="spec-chips">
              <li>
                <Ico name="bed" sm /> {p.bedrooms ?? '—'} chambres
              </li>
              <li>
                <Ico name="bath" sm /> {p.baths ?? '—'} bains
              </li>
              <li>
                <Ico name="size" sm /> {surface(p.surface, unit)}
              </li>
            </ul>
            <hr className="divider" />
            <h2>Description</h2>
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
                <Link className="list-row link-row" href={`/inquiries/${i.id}/edit`} key={i.id}>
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
            {perfChart.some(Boolean) ? (
              <>
                <p className="small muted" style={{ margin: '18px 0 6px' }}>
                  Demandes reçues par mois
                </p>
                <Bars values={perfChart} labels={perfLabels} unit="demande(s)" />
              </>
            ) : (
              <p className="small muted" style={{ marginTop: 14 }}>
                Aucune demande reçue sur les six derniers mois.
              </p>
            )}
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
            {synced && !publishable && !p.published ? <p className="form-msg error">Votre licence MLS ne permet pas de publier cette annonce. Elle reste visible dans votre CRM.</p> : <form action={togglePublish}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="publish" value={String(!p.published)} />
              <SubmitButton icon={p.published ? 'eye' : 'globe'} className={`btn block ${p.published ? '' : 'primary'}`}>
                {p.published ? 'Dépublier' : 'Publier'}
              </SubmitButton>
            </form>}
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

          {synced ? (
            <Card title="Annonce MLS" sub={notice?.demo ? 'Démonstration : annonce fictive' : notice?.mls}>
              <dl className="facts">
                <div><dt>Numéro MLS</dt><dd>{notice?.number || '—'}</dd></div>
                <div><dt>Agence</dt><dd>{notice?.office || '—'}</dd></div>
                <div><dt>Dernière synchronisation</dt><dd>{notice?.updated ? new Date(notice.updated).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—'}</dd></div>
              </dl>
              <p className="small muted" style={{ marginTop: 10 }}>Prix, statut, photos et description se modifient dans Flexmls. La prochaine synchronisation les reprendra ici.</p>
              {notice?.disclaimer ? <p className="tiny muted" style={{ marginTop: 8 }}>{notice.disclaimer}</p> : null}
            </Card>
          ) : <Card title="Gestion du bien">
            <div className="form-field">
              <label htmlFor="prop-status">Statut commercial</label>
              <PropertyStatusSelect id={p.id} status={p.status} />
            </div>
            <hr className="divider" />
            <ConfirmForm
              action={deleteProperty}
              fields={{ id: p.id }}
              title="Supprimer ce bien ?"
              text={`« ${p.address} » sera retiré du CRM et de votre site public. Cette action est définitive.`}
              confirmLabel="Supprimer le bien"
              className="btn danger block"
            >
              Supprimer la propriété
            </ConfirmForm>
          </Card>}
        </div>
      </div>
    </AppShell>
  );
}
