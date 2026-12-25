import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { AppShell } from '../../../../components/app-shell';
import { SubmitButton } from '../../../../components/form-controls';
import { RefreshButton } from '../../../../components/refresh-button';
import { featureLabels } from '../../../../core/listing-search';
import { getAgentMls } from '../../../../lib/mls/agent';
import { fromSquareFeet } from '../../../../lib/mls/convert';
import { getMarketListing, siteSearch } from '../../../../lib/mls/market';
import { rows } from '../../../../lib/mls/server';
import { MlsError, type NormalizedListing } from '../../../../lib/mls/types';
import { dateFmt, surface } from '../../../../lib/ui/format';
import { Ico } from '../../../../lib/ui/icons';
import { Card, ErrorState, PageHead, StatusBadge } from '../../../../lib/ui/primitives';
import { getShellData } from '../../../../lib/ui/shell-data';
import { PropertyGallery } from '../../property-gallery';
import { forgetListing, linkLead, saveListing, saveNote, unlinkLead } from '../actions';
import { mlsPlace, mlsPrice, MlsTabs } from '../ui';

export const metadata: Metadata = { title: 'Annonce MLS — Haven' };

export default async function MlsListingPage({ params }: PageProps<'/properties/mls/[key]'>) {
  const [{ key }, shell, agent] = await Promise.all([params, getShellData(), getAgentMls()]);
  if (!shell || !agent) redirect('/auth/login');
  if (!agent.features.mls_explorer || !agent.active) redirect('/properties/mls');
  const { db, active: { config }, locale } = agent;
  const frame = (children: React.ReactNode) => <AppShell active="properties" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>{children}</AppShell>;
  let l: NormalizedListing | null;
  try { l = await getMarketListing(db, agent.active, decodeURIComponent(key).slice(0, 100)); } catch (error) {
    if (!(error instanceof MlsError)) throw error;
    return frame(<><PageHead title="Annonce MLS" /><MlsTabs agent={agent} tab="mls" /><section className="card"><ErrorState action={<RefreshButton />}>{error.message}</ErrorState></section></>);
  }
  if (!l) notFound();

  const [copy, leadList, site] = await Promise.all([
    db.from('mls_listings').select('id').eq('config_id', config.id).eq('scope', config.shared_catalog ? 'shared' : agent.tenant).eq('mls_id', l.mlsId).eq('listing_key', l.key).maybeSingle(),
    db.from('leads').select('id, name').eq('tenant_id', agent.tenant).order('name').limit(500), siteSearch(db, agent.tenant),
  ]);
  const id = rows<{ id: string } | null>(copy)?.id;
  const leads = rows<{ id: string; name: string }[]>(leadList);
  const [mine, links] = id ? await Promise.all([
    db.from('agent_mls_listings').select('note').eq('tenant_id', agent.tenant).eq('user_id', agent.userId).eq('listing_id', id).maybeSingle(),
    db.from('lead_properties').select('lead_id').eq('tenant_id', agent.tenant).eq('listing_id', id),
  ]) : [null, null];
  const followed = mine ? rows<{ note: string } | null>(mine) : null;
  const linked = links ? rows<{ lead_id: string }[]>(links).map((x) => x.lead_id) : [];
  const facts: [string, string][] = [
    ['Numéro MLS', l.number], ['Type', l.type], ['Transaction', l.transaction], ['Surface', surface(fromSquareFeet(l.squareFeet, locale.unit), locale.unit)], ['Chambres', String(l.bedrooms ?? '—')], ['Salles de bain', String(l.baths ?? '—')],
    ['Construction', String(l.yearBuilt ?? '—')], ...(l.features.length ? [['Équipements', featureLabels(l.features).join(', ')] as [string, string]] : []), ['Quartier', l.neighborhood || '—'], ['Ville', `${l.city} ${l.state} ${l.zip}`],
  ];
  return frame(
    <>
      <PageHead title={mlsPlace(l)} desc={`${l.city} · Annonce du MLS, en lecture seule`} actions={<>
        <Link className="btn" href="/properties/mls"><Ico name="left" />Recherche MLS</Link>
        {!agent.canEdit ? null : followed && id
          ? <form action={forgetListing}><input type="hidden" name="id" value={id} /><SubmitButton className="btn" icon="x">Ne plus suivre</SubmitButton></form>
          : <form action={saveListing}><input type="hidden" name="key" value={l.key} /><SubmitButton icon="heart">Suivre</SubmitButton></form>}
      </>} />
      <MlsTabs agent={agent} tab="mls" />
      <div className="grid two">
        <div className="stack">
          <section className="card pad">
            <PropertyGallery id={l.key} address={mlsPlace(l)} photos={l.photos.map((p) => p.url)} />
            <div className="price-line"><div className="figure">{mlsPrice(l, config.currency)}</div><StatusBadge value={l.status} /></div>
            <hr className="divider" />
            <h2>Description</h2>
            <p className="muted" style={{ marginTop: 9, whiteSpace: 'pre-wrap' }}>{l.description || 'Aucune description dans le MLS.'}</p>
          </section>
          <Card title="Source">
            <p>{l.office || 'Agence non communiquée'}{l.agent ? ` · ${l.agent}` : ''}</p>
            <p className="muted small">{[l.officePhone, l.officeEmail].filter(Boolean).join(' · ')}</p>
            <p className="tiny muted" style={{ marginTop: 8 }}>{config.mode === 'demo' ? 'Annonce fictive de démonstration. ' : ''}{l.modifiedAt ? `Modifiée dans le MLS le ${dateFmt(l.modifiedAt).replace(/\.$/, '')}. ` : ''}{config.capabilities.disclaimer}</p>
          </Card>
        </div>
        <div className="stack" style={{ alignContent: 'start' }}>
          <Card title="Caractéristiques"><dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Card>
          <Card title="Leads intéressés" sub="Visible par votre équipe uniquement">
            {linked.map((leadId) => (
              <div className="list-row" key={leadId}><Link className="grow strong" href={`/leads/${leadId}`}>{leads.find((x) => x.id === leadId)?.name ?? 'Lead'}</Link>
                {agent.canEdit ? <form action={unlinkLead}><input type="hidden" name="lead" value={leadId} /><input type="hidden" name="id" value={id} /><button className="btn ghost" aria-label="Retirer ce lead"><Ico name="x" sm /></button></form> : null}</div>
            ))}
            {agent.canEdit && leads.some((x) => !linked.includes(x.id)) ? <form action={linkLead} className="inline" style={{ marginTop: 10 }}><input type="hidden" name="key" value={l.key} />
              <select name="lead" required defaultValue="" aria-label="Lead"><option value="" disabled>Choisir un lead</option>{leads.filter((x) => !linked.includes(x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select><SubmitButton className="btn" icon="plus">Associer</SubmitButton></form> : null}
          </Card>
          {followed && id && agent.canEdit ? <Card title="Note privée" sub="Jamais publiée ni envoyée au MLS"><form action={saveNote}><input type="hidden" name="id" value={id} /><textarea name="note" rows={4} maxLength={2000} defaultValue={followed.note} aria-label="Note privée" style={{ width: '100%', marginBottom: 10 }} /><SubmitButton className="btn" icon="check">Enregistrer la note</SubmitButton></form></Card> : null}
          <Card title="Partager avec un client">
            {site.idx ? <><p className="small muted" style={{ marginBottom: 10 }}>Votre licence IDX permet d’afficher cette annonce sur votre site, avec les mentions du MLS.</p><a className="btn block" target="_blank" rel="noopener noreferrer" href={`/vitrine/${agent.tenant}?view=detail&mls=${encodeURIComponent(l.key)}`}><Ico name="external" />Ouvrir la page à partager</a></>
              : <p className="small muted">Consulter une annonce ne donne pas le droit de la diffuser. Le partage s’ouvre avec une licence IDX et la recherche avancée de votre site.</p>}
          </Card>
        </div>
      </div>
    </>,
  );
}
