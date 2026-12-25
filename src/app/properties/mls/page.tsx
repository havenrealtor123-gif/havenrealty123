import type { Metadata } from 'next';
import Form from 'next/form';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '../../../components/app-shell';
import { SubmitButton } from '../../../components/form-controls';
import { RefreshButton } from '../../../components/refresh-button';
import { FEATURES, pricesReversed, readCriteria, SEARCH_TYPES, SORTS, writeCriteria } from '../../../core/listing-search';
import { getAgentMls, type AgentMls } from '../../../lib/mls/agent';
import { searchMarket, toMarket } from '../../../lib/mls/market';
import { adapterFor, clientFor, rows } from '../../../lib/mls/server';
import { MlsError, type MarketQuery, type Page } from '../../../lib/mls/types';
import { Ico } from '../../../lib/ui/icons';
import { Empty, ErrorState, PageHead, Pager } from '../../../lib/ui/primitives';
import { getShellData } from '../../../lib/ui/shell-data';
import { deleteSearch, saveListing, saveSearch } from './actions';
import { MlsCard, MlsTabs } from './ui';

export const metadata: Metadata = { title: 'Recherche MLS — Haven' };
const SIZE = 12;
const ERRORS: Record<string, string> = { gone: 'Cette annonce n’est plus disponible dans le MLS.', unavailable: 'Le MLS n’a pas répondu. Réessayez dans quelques minutes.' };

export default async function MlsExplorerPage({ searchParams }: PageProps<'/properties/mls'>) {
  const [shell, agent, sp] = await Promise.all([getShellData(), getAgentMls(), searchParams]);
  if (!shell || !agent) redirect('/auth/login');
  if (!agent.features.mls_explorer || !agent.links.length) redirect('/properties');
  return (
    <AppShell active="properties" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead title="Recherche MLS" desc="Consultez le marché à la demande. Rien n’est importé tant que vous ne suivez pas une annonce." />
      <MlsTabs agent={agent} tab="mls" />
      {typeof sp.error === 'string' && ERRORS[sp.error] ? <p className="form-msg error" role="alert">{ERRORS[sp.error]}</p> : null}
      {agent.active ? <Explorer agent={agent} sp={sp} /> : (
        <section className="card"><Empty action={<Link className="btn primary" href="/account/flexmls">Connecter Flexmls</Link>}>Connectez votre compte Flexmls pour rechercher dans le MLS.</Empty></section>
      )}
    </AppShell>
  );
}

async function Explorer({ agent, sp }: { agent: AgentMls; sp: Record<string, string | string[] | undefined> }) {
  const link = agent.active!, { config } = link, { unit } = agent.locale, { currency } = config;
  const one = (key: string) => String([sp[key] ?? ''].flat()[0]).trim();
  const criteria = readCriteria(sp);
  const adapter = adapterFor(clientFor(agent.db, config), config);
  // Only the filters this MLS can really apply are offered.
  const can = (over: Partial<MarketQuery>) => adapter.unsupported({ ...readCriteria({}), ...over }).length === 0;
  const extras = FEATURES.filter((f) => can({ features: [f.code] }));
  const status = (['Actif', 'Sous contrat', 'Vendu'] as const).find((s) => s === one('statut')) ?? '';
  const query: MarketQuery = {
    ...toMarket({ ...criteria, zone: [], features: criteria.features.filter((code) => extras.some((f) => f.code === code)) }, unit === 'm²'),
    status, number: one('mls').slice(0, 40), state: /^[a-z]{2}$/i.test(one('etat')) ? one('etat').toUpperCase() : '', yearMin: /^(18|19|20)\d\d$/.test(one('annee')) ? Number(one('annee')) : null,
  };
  const page = Math.max(1, Math.min(500, Number.parseInt(one('page'), 10) || 1));
  const params = new URLSearchParams([...writeCriteria({ ...criteria, zone: [] }), ...(['statut', 'mls', 'etat', 'annee'] as const).map((k): [string, string] => [k, one(k)]).filter(([, v]) => v)]);
  const [searches, saved] = await Promise.all([
    agent.db.from('mls_saved_searches').select('id, name, query').eq('tenant_id', agent.tenant).eq('user_id', agent.userId).order('created_at'),
    agent.db.from('agent_mls_listings').select('listing_id').eq('tenant_id', agent.tenant).eq('user_id', agent.userId),
  ]);
  const followed = rows<{ listing_id: string }[]>(saved).map((s) => s.listing_id);
  const keys = new Set(followed.length ? rows<{ listing_key: string }[]>(await agent.db.from('mls_listings').select('listing_key').in('id', followed)).map((l) => l.listing_key) : []);

  let result: Page | null = null, problem = '';
  if (pricesReversed(criteria)) problem = 'Le prix minimum dépasse le prix maximum.';
  else try { result = await searchMarket(agent.db, link, query, { skip: (page - 1) * SIZE, limit: SIZE }); } catch (error) {
    if (!(error instanceof MlsError)) throw error;
    problem = error.message;
  }
  const pages = Math.max(1, Math.ceil((result?.total ?? 0) / SIZE));
  const field = (name: string, label: string, value: string | number | null, more: Record<string, unknown> = {}) => <div className="form-field"><label htmlFor={`x-${name}`}>{label}</label><input id={`x-${name}`} name={name} defaultValue={value ?? ''} {...more} /></div>;
  const select = (name: string, label: string, value: string, options: [string, string][]) => <div className="form-field"><label htmlFor={`x-${name}`}>{label}</label><select id={`x-${name}`} name={name} defaultValue={value}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>;
  const least: [string, string][] = [['', 'Indifférent'], ...[1, 2, 3, 4, 5].map((n): [string, string] => [String(n), `${n} et plus`])];
  return (
    <>
      <section className="card pad" style={{ marginBottom: 18 }}>
        <Form action="/properties/mls" key={params.toString()}>
          <div className="form-grid mls-filters">
            {field('lieu', 'Ville, quartier, code postal ou adresse', criteria.place)}
            {select('transaction', 'Transaction', criteria.transaction, [['', 'Toutes'], ['Vente', 'Vente'], ...(can({ transaction: 'Location' }) ? [['Location', 'Location'] as [string, string]] : [])])}
            {select('type', 'Type de bien', criteria.type, [['', 'Tous'], ...SEARCH_TYPES.filter((type) => can({ type })).map((t): [string, string] => [t, t])])}
            {select('statut', 'Statut', status, [['', 'Actif ou sous contrat'], ['Actif', 'Actif'], ['Sous contrat', 'Sous contrat'], ['Vendu', 'Vendu']])}
            {field('prix_min', `Prix min. (${currency})`, criteria.min, { type: 'number', min: 0 })}{field('prix_max', `Prix max. (${currency})`, criteria.max, { type: 'number', min: 0 })}
            {select('chambres', 'Chambres', String(criteria.beds || ''), least)}{select('bains', 'Salles de bain', String(criteria.baths || ''), least)}
            {field('surface', `Surface min. (${unit})`, criteria.surface, { type: 'number', min: 0 })}{field('annee', 'Construit depuis', query.yearMin ?? '', { type: 'number', min: 1800, max: 2100 })}
            {field('etat', 'État (2 lettres)', query.state ?? '', { maxLength: 2 })}{field('mls', 'Numéro MLS', query.number ?? '')}
            {select('tri', 'Trier par', criteria.sort, SORTS.map((s): [string, string] => [s.key, s.label]))}
          </div>
          {extras.length ? <fieldset className="mls-extras"><legend className="field-label">Équipements</legend>{extras.map((f) => <label key={f.code}><input type="checkbox" className="check" name="equip" value={f.code} defaultChecked={criteria.features.includes(f.code)} /> {f.label}</label>)}</fieldset> : null}
          <div className="inline" style={{ marginTop: 16 }}><SubmitButton icon="search">Rechercher</SubmitButton><Link className="btn ghost" href="/properties/mls">Effacer</Link></div>
        </Form>
        <div className="inline mls-saved" style={{ flexWrap: 'wrap', gap: 10 }}>
          {rows<{ id: string; name: string; query: string }[]>(searches).map((s) => (
            <span className="inline" key={s.id} style={{ gap: 2 }}>
              <Link className="btn" href={`/properties/mls?${s.query}`}>{s.name}</Link>
              {agent.canEdit ? <form action={deleteSearch}><input type="hidden" name="id" value={s.id} /><button className="btn ghost" aria-label={`Supprimer la recherche ${s.name}`}><Ico name="x" sm /></button></form> : null}
            </span>
          ))}
          {agent.canEdit && params.size ? <form action={saveSearch} className="inline"><input type="hidden" name="query" value={params.toString()} /><input name="name" required maxLength={80} placeholder="Nom de cette recherche" aria-label="Nom de cette recherche" /><SubmitButton className="btn" icon="plus">Enregistrer la recherche</SubmitButton></form> : null}
        </div>
      </section>
      <section className="card">
        {problem ? <ErrorState action={<RefreshButton />}>{problem}</ErrorState>
          : !result?.items.length ? <Empty>Aucune annonce du MLS ne correspond à ces critères.</Empty>
          : <div className="property-grid">{result.items.map((l) => (
            <MlsCard key={l.key} l={l} locale={agent.locale} currency={currency} demo={config.mode === 'demo'}>
              {keys.has(l.key) ? <span className="badge green">Suivie</span> : agent.canEdit ? <form action={saveListing}><input type="hidden" name="key" value={l.key} /><SubmitButton className="btn ghost" icon="heart">Suivre</SubmitButton></form> : null}
            </MlsCard>))}</div>}
        <div className="table-foot">
          <span className="small muted">{result?.total ?? 0} annonce(s) dans {link.connection.mls_name || 'le MLS'}</span>
          <Pager page={page} totalPages={pages} href={(p) => { const u = new URLSearchParams(params); if (p > 1) u.set('page', String(p)); return `/properties/mls?${u}`; }} />
        </div>
        {config.capabilities.disclaimer ? <p className="tiny muted pad">{config.capabilities.disclaimer}</p> : null}
      </section>
    </>
  );
}
