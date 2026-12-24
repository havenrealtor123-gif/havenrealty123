import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '../../../components/app-shell';
import { AutoSelect, ConfirmForm, SubmitButton } from '../../../components/form-controls';
import { RefreshButton } from '../../../components/refresh-button';
import { currencyMatches, getAgentMls, type AgentMls, type MlsLink } from '../../../lib/mls/agent';
import { rows } from '../../../lib/mls/server';
import { relativeTime } from '../../../lib/ui/format';
import { Ico } from '../../../lib/ui/icons';
import { Badge, Card, Empty, PageHead } from '../../../lib/ui/primitives';
import { getShellData } from '../../../lib/ui/shell-data';
import { connectMls, disconnectMls, setAutoSync, syncNow } from './actions';

export const metadata: Metadata = { title: 'Flexmls — Haven' };
// The first synchronisation goes on after the answer of the actions of this page.
export const maxDuration = 60;

const OK: Record<string, string> = {
  connected: 'Compte connecté. Vos annonces arrivent, actualisez dans quelques instants.',
  sync: 'Synchronisation lancée.', disconnected: 'Compte déconnecté. Les annonces MLS ont été retirées de votre CRM ; vos biens ajoutés à la main sont intacts.',
};
const ERRORS: Record<string, string> = {
  state: 'La demande de connexion a expiré ou ne vient pas de cette session. Recommencez.', refused: 'La connexion a été refusée par Flexmls ou annulée.',
  rights: 'Cette action n’est pas ouverte à votre compte.', config: 'L’intégration n’est pas entièrement configurée. Contactez l’administrateur HAVEN.',
  unavailable: 'Flexmls ne répond pas. Réessayez dans quelques minutes.', currency: 'La devise de ce MLS diffère de celle de votre profil. Corrigez-la dans Paramètres, Localisation, avant de vous connecter.',
  wait: 'Une synchronisation vient d’être lancée. Attendez une minute.',
};
const JOB: Record<string, string> = { own: 'Mise à jour', reconcile: 'Synchronisation complète', saved: 'Annonces suivies' };
type Job = { id: number; kind: string; status: string; stats: Record<string, number>; error: string; created_at: string };

export default async function FlexmlsPage({ searchParams }: PageProps<'/account/flexmls'>) {
  const [shell, agent, sp] = await Promise.all([getShellData(), getAgentMls(), searchParams]);
  if (!shell || !agent) redirect('/auth/login');
  return (
    <AppShell active="settings" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead title="Flexmls" desc="Connectez votre compte pour retrouver vos annonces MLS dans HAVEN. C’est facultatif : tout le CRM fonctionne sans."
        actions={<><Link className="btn" href="/account"><Ico name="left" />Paramètres</Link><RefreshButton label="Actualiser" className="btn" /></>} />
      {typeof sp.ok === 'string' && OK[sp.ok] ? <p className="form-msg ok" role="status">{OK[sp.ok]}</p> : null}
      {typeof sp.error === 'string' && ERRORS[sp.error] ? <p className="form-msg error" role="alert">{ERRORS[sp.error]}</p> : null}
      {agent.links.length ? (
        <div className="stack">{agent.links.map((link) => <Connection key={link.config.id} agent={agent} link={link} />)}</div>
      ) : (
        <Card title="Aucun MLS disponible"><Empty>L’administrateur HAVEN n’a pas encore ouvert de MLS à votre espace.</Empty></Card>
      )}
    </AppShell>
  );
}

async function Connection({ agent, link: { config, connection } }: { agent: AgentMls; link: MlsLink }) {
  const demo = config.mode === 'demo' ? <Badge tone="amber">Démonstration</Badge> : null;
  if (!connection) {
    return (
      <Card title={config.name} sub="Non connecté" action={demo}>
        <p className="muted" style={{ marginBottom: 16 }}>
          {config.mode === 'demo' ? 'Connexion simulée : les annonces importées sont fictives et disparaissent à la déconnexion.' : 'Vous serez dirigé vers le site officiel de Flexmls. HAVEN ne voit et ne conserve jamais votre mot de passe.'}
        </p>
        {!currencyMatches(config, agent.locale) ? <p className="form-msg error" role="alert">Ce MLS est en {config.currency}, votre profil en {agent.locale.currency}. {ERRORS.currency.split('. ')[1]}</p>
          : !agent.features.mls_auth || !agent.canEdit ? <p className="muted small">La connexion n’est pas ouverte à votre compte pour le moment.</p>
          : <form action={connectMls}><input type="hidden" name="config" value={config.id} /><SubmitButton icon="lock">Connecter mon compte Flexmls</SubmitButton></form>}
      </Card>
    );
  }
  const [jobs, own] = await Promise.all([
    agent.db.from('mls_sync_jobs').select('id, kind, status, stats, error, created_at').eq('connection_id', connection.id).order('id', { ascending: false }).limit(5),
    agent.db.from('properties').select('id', { count: 'exact', head: true }).eq('tenant_id', agent.tenant).eq('mls_connection_id', connection.id),
  ]);
  const list = rows<Job[]>(jobs);
  const active = connection.status === 'active';
  const running = list.some((job) => job.status === 'running' || job.status === 'queued');
  return (
    <Card title={config.name} sub={connection.account_name} action={<span className="inline">{demo}<Badge tone={active ? 'green' : 'red'}>{active ? 'Connecté' : 'À reconnecter'}</Badge></span>}>
      {connection.last_error ? <p className="form-msg error" role="alert" style={{ marginBottom: 14 }}>{connection.last_error}</p> : null}
      <dl className="facts">
        <div><dt>MLS</dt><dd>{connection.mls_name || '—'}</dd></div>
        <div><dt>Annonces synchronisées</dt><dd>{own.count ?? 0}</dd></div>
        <div><dt>Dernière synchronisation</dt><dd>{connection.last_sync_at ? relativeTime(connection.last_sync_at) : 'Jamais'}</dd></div>
        <div><dt>Fréquence</dt><dd>{connection.auto_sync ? `Toutes les ${config.own_minutes} min` : 'À la demande'}</dd></div>
      </dl>
      {agent.canEdit ? (
        <div className="inline" style={{ flexWrap: 'wrap', alignItems: 'center', gap: 10, margin: '18px 0' }}>
          {active && agent.features.mls_sync ? <form action={syncNow}><input type="hidden" name="config" value={config.id} /><SubmitButton icon="download" disabled={running}>{running ? 'Synchronisation en cours' : 'Synchroniser maintenant'}</SubmitButton></form> : null}
          {agent.features.mls_auth ? <form action={connectMls}><input type="hidden" name="config" value={config.id} /><SubmitButton icon="lock" className={active ? 'btn' : 'btn primary'}>Reconnecter</SubmitButton></form> : null}
          <ConfirmForm action={disconnectMls} fields={{ config: config.id }} title="Déconnecter Flexmls ?" confirmLabel="Déconnecter" className="btn danger"
            text="Les annonces MLS et les annonces suivies seront retirées de votre CRM et de votre site. Vos biens ajoutés à la main ne changent pas.">Déconnecter</ConfirmForm>
          <AutoSelect action={setAutoSync} fields={{ config: config.id }} name="auto" value={String(connection.auto_sync)} label="Synchronisation automatique"
            options={[{ value: 'true', label: 'Synchronisation automatique' }, { value: 'false', label: 'Synchronisation manuelle' }]} />
        </div>
      ) : null}
      {list.map((job) => (
        <div className="list-row" key={job.id}>
          <div className="grow">
            <div className="strong">{JOB[job.kind]}</div>
            <div className="small muted">{relativeTime(job.created_at)}{job.stats.read ? ` · ${job.stats.read} lue(s)` : ''}{job.stats.added ? ` · ${job.stats.added} ajoutée(s)` : ''}{job.stats.changed ? ` · ${job.stats.changed} modifiée(s)` : ''}{job.stats.removed ? ` · ${job.stats.removed} retirée(s)` : ''}{job.error ? ` · ${job.error}` : ''}</div>
          </div>
          <Badge tone={{ done: 'green', failed: 'red' }[job.status] ?? 'amber'}>{{ done: 'Terminée', failed: 'Échec', running: 'En cours', queued: 'En attente' }[job.status]}</Badge>
        </div>
      ))}
    </Card>
  );
}
