'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { MlsConfig } from '../lib/mls/types';
import { useConfirm } from './admin-confirm';

type Tenant = { id: string; name: string; company: string };
type Data = {
  canEdit: boolean; labels: Record<string, string>; flags: { key: string; mode: string; tenants: string[] }[]; configs: MlsConfig[];
  secrets: { config_id: string; name: string; updated_at: string }[]; tenants: Tenant[];
  connections: { id: string; config_id: string; tenant_id: string; status: string; account_name: string; last_sync_at: string | null; last_error: string }[];
  logs: { id: number; config_id: string | null; level: string; event: string; message: string; created_at: string }[]; usage: { config_id: string; bucket: string; calls: number }[];
  figures: { connections: number; broken: number; listings: number; published: number; waiting: number; failed: number };
  ready: { encryption: boolean; cron: boolean; mail: boolean };
};
const NEW = { name: '', mode: 'disabled', adapter: 'spark', auth_method: 'oidc', api_role: 'private', client_id: '', site_origin: '', replication: false, shared_catalog: false, currency: 'USD', mapping: {}, tenants: [], own_minutes: 15, saved_minutes: 30, reconcile_hours: 12, quota: 1500, allow_publication: false, allow_idx_search: false, allow_ai: false, allow_indexing: false, license_reference: '', license_until: null, suspended: false } as unknown as MlsConfig;
const MODES: Record<string, string> = { disabled: 'Désactivé', demo: 'Démonstration', live: 'Production' };
const when = (date: string | null) => (date ? new Date(date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'jamais');

/** Super Admin, Intégrations: MLS providers. The server checks the role again for every action. */
export function MlsPanel() {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<MlsConfig | null>(null);
  const { ask, window: confirmation } = useConfirm();

  const reload = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/mls');
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Chargement impossible.');
      setData(body as Data); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Chargement impossible.'); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  async function act(type: string, payload: Record<string, unknown>): Promise<boolean> {
    setBusy(true); setMessage(''); setFailed(false);
    try {
      const response = await fetch('/api/admin/mls', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type, payload }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Action refusée.');
      setMessage(body.message || 'Enregistré.'); await reload(); return true;
    } catch (e) { setFailed(true); setMessage(e instanceof Error ? e.message : 'Action refusée.'); return false; } finally { setBusy(false); }
  }

  if (error) return <section className="card pad a-failure"><h2>MLS Providers</h2><p role="alert">{error}</p><button className="btn" onClick={() => void reload()}>Réessayer</button></section>;
  if (!data) return <div role="status" aria-label="Chargement…"><span className="skeleton-card" /></div>;
  const { figures, ready, canEdit } = data;
  const name = (id: string) => { const t = data.tenants.find((x) => x.id === id); return t?.company || t?.name || id.slice(0, 8); };
  return (
    <section className="haven-studio" id="mls-providers">
      <header className="a-section-head"><h2>MLS Providers</h2><p className="muted">HAVEN MLS Connect : Flexmls (Spark API, RESO). Tout est désactivé tant que vous ne l’ouvrez pas.</p></header>
      <p role="status" aria-live="polite" className={`a-status ${failed ? 'refused' : ''}`}>{message}</p>
      <dl className="card a-figures">
        {([['Agents connectés', figures.connections], ['À reconnecter', figures.broken], ['Annonces synchronisées', figures.listings], ['Annonces MLS publiées', figures.published], ['Synchronisations en attente', figures.waiting], ['Échecs sur 24 h', figures.failed]] as const).map(([label, value]) => <div key={label} className={value && (label === 'À reconnecter' || label === 'Échecs sur 24 h') ? 'bad' : ''}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      {!ready.encryption ? <p className="a-note warn">Clé de chiffrement absente (MLS_ENCRYPTION_KEY) : aucun secret ni compte ne peut être enregistré.</p> : null}
      {!ready.cron ? <p className="a-note warn">Planificateur non configuré (CRON_SECRET) : seules les synchronisations lancées à la main fonctionnent.</p> : null}
      {!ready.mail ? <p className="a-note warn">Aucun service d’e-mail configuré : les alertes préviennent l’agent, pas le visiteur.</p> : null}

      <section className="card pad">
        <div className="card-head"><h3>Modules</h3></div>
        <div className="a-modules">{data.flags.map((flag) => <FlagRow key={`${flag.key}-${flag.mode}-${flag.tenants.length}`} flag={flag} label={data.labels[flag.key]} tenants={data.tenants} disabled={!canEdit || busy} save={(mode, tenants) => act('flag', { key: flag.key, mode, tenants })} />)}</div>
      </section>

      <section className="card pad">
      <div className="card-head"><h3>Configurations</h3>{canEdit && !editing ? <button className="btn primary" onClick={() => setEditing(NEW)}>Ajouter un MLS</button> : null}</div>
      {!data.configs.length && !editing ? <p className="muted">Aucune configuration.</p> : null}
      {data.configs.map((config) => {
        const calls = data.usage.filter((u) => u.config_id === config.id);
        const secret = data.secrets.find((s) => s.config_id === config.id && s.name === (config.auth_method === 'token' ? 'access_token' : 'client_secret'));
        return (
          <article className="a-config" key={config.id} data-config={config.name}>
            <div className="a-version"><h4>{config.name}</h4><span className={`badge ${config.suspended ? 'red' : config.mode === 'live' ? 'green' : config.mode === 'demo' ? 'amber' : 'gray'}`}>{config.suspended ? 'Suspendu' : MODES[config.mode]}</span></div>
            <p className="small muted">
              Flexmls · {config.adapter === 'reso' ? 'RESO Web API' : 'Spark API'} · clé {config.api_role.toUpperCase()} · {config.tenants.length ? `${config.tenants.length} agent(s)` : 'tous les agents'} · {data.connections.filter((c) => c.config_id === config.id).length} connexion(s) · pointe de {Math.max(0, ...calls.map((c) => c.calls))} requête(s) en 5 min sur {config.quota}
              <br />Dernier test réussi : {when(config.tested_at)}{config.test_message ? ` · ${config.test_message}` : ''}
              {config.mode !== 'demo' ? <><br />Secret : {secret ? `enregistré le ${when(secret.updated_at)}` : 'absent'}</> : null}
            </p>
            {canEdit ? <div className="haven-actions">
              <button className="btn" disabled={busy} onClick={() => setEditing(config)}>Modifier</button>
              <button className="btn" disabled={busy} onClick={() => void act('test', { id: config.id })}>Tester la connexion</button>
              <button className="btn" disabled={busy} onClick={() => void act('config', { ...config, suspended: !config.suspended })}>{config.suspended ? 'Réactiver' : 'Suspendre'}</button>
              <button className="btn danger" disabled={busy} onClick={async () => { if (await ask(`Supprimer la configuration « ${config.name} » ?`, 'Cette action est irréversible.', 'Supprimer')) void act('delete', { id: config.id }); }}>Supprimer</button>
            </div> : null}
            {canEdit && config.mode !== 'demo' ? <SecretForm label={config.auth_method === 'token' ? 'Jeton d’accès' : 'Secret client'} known={Boolean(secret)} busy={busy} save={(value) => act('secret', { id: config.id, value })} /> : null}
            {canEdit && config.mode === 'demo' ? <div className="haven-actions a-demo">
              <label>Simuler une panne <select value={config.demo.failure ?? ''} disabled={busy} onChange={(e) => void act('demo', { id: config.id, failure: e.target.value })}>
                {[['', 'Aucune'], ['down', 'MLS indisponible'], ['quota', 'Quota dépassé'], ['expired', 'Session expirée'], ['permission', 'Permission manquante'], ['invalid', 'Réponse illisible']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></label>
              {[['price', 'Baisser un prix'], ['fresh', 'Ajouter une annonce'], ['removed', 'Retirer une annonce']].map(([bump, label]) => <button key={bump} className="btn" disabled={busy} onClick={() => void act('demo', { id: config.id, bump })}>{label}</button>)}
            </div> : null}
          </article>
        );
      })}
      {editing ? <ConfigForm key={editing.id ?? 'new'} config={editing} tenants={data.tenants} busy={busy} cancel={() => setEditing(null)} save={async (payload) => { if (await act('config', payload)) setEditing(null); }} /> : null}
      </section>

      <section className="card a-grid">
      <div className="a-grid-head"><h3>Agents</h3></div>
      {data.connections.length ? <div className="admin-table"><table><thead><tr>{['Agent', 'Configuration', 'État', 'Dernière synchronisation', 'Erreur'].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>
        {data.connections.map((c) => <tr key={c.id}><td className="cell-main"><strong>{name(c.tenant_id)}</strong></td><td data-label="Configuration">{data.configs.find((x) => x.id === c.config_id)?.name}</td><td data-label="État"><span className={`badge ${c.status === 'active' ? 'green' : 'red'}`}>{c.status === 'active' ? 'Connecté' : 'À reconnecter'}</span></td><td data-label="Dernière synchronisation">{when(c.last_sync_at)}</td><td data-label="Erreur" className="wrap">{c.last_error || '—'}</td></tr>)}
      </tbody></table></div> : <p className="muted a-none">Aucun agent connecté.</p>}
      </section>

      <section className="card a-grid">
      <div className="a-grid-head"><h3>Journal</h3></div>
      {data.logs.length ? <div className="admin-table"><table><thead><tr>{['Date', 'Niveau', 'Événement', 'Détail'].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>
        {data.logs.map((l) => <tr key={l.id}><td data-label="Date">{when(l.created_at)}</td><td data-label="Niveau"><span className={`badge ${{ warning: 'amber', error: 'red' }[l.level] ?? 'gray'}`}>{{ info: 'Info', warning: 'Avertissement', error: 'Erreur' }[l.level]}</span></td><td data-label="Événement">{l.event}</td><td data-label="Détail" className="wrap">{l.message || '—'}</td></tr>)}
      </tbody></table></div> : <p className="muted a-none">Aucun événement.</p>}
      </section>
      {confirmation}
    </section>
  );
}

function Agents({ tenants, chosen, set, disabled }: { tenants: Tenant[]; chosen: string[]; set: (ids: string[]) => void; disabled?: boolean }) {
  return (
    <label>Agents concernés (Ctrl ou Cmd pour en choisir plusieurs)
      <select multiple size={Math.min(6, Math.max(2, tenants.length))} value={chosen} disabled={disabled} onChange={(e) => set([...e.target.selectedOptions].map((o) => o.value))}>
        {tenants.map((t) => <option key={t.id} value={t.id}>{t.company || t.name}</option>)}
      </select>
    </label>
  );
}

function FlagRow({ flag, label, tenants, disabled, save }: { flag: Data['flags'][number]; label: string; tenants: Tenant[]; disabled: boolean; save: (mode: string, tenants: string[]) => Promise<boolean> }) {
  const [mode, setMode] = useState(flag.mode);
  const [chosen, setChosen] = useState(flag.tenants);
  return (
    <div className={`a-module is-${mode}`}>
      <label><span>{label}</span>
        <select aria-label={label} value={mode} disabled={disabled} onChange={(e) => { setMode(e.target.value); if (e.target.value !== 'selected') void save(e.target.value, []); }}>
          <option value="off">Désactivé</option><option value="selected">Agents choisis</option><option value="on">Tous les agents</option>
        </select>
      </label>
      {mode === 'selected' ? <div className="a-module-agents"><Agents tenants={tenants} chosen={chosen} set={setChosen} disabled={disabled} /><button className="btn" disabled={disabled || !chosen.length} onClick={() => void save('selected', chosen)}>Enregistrer {label}</button></div> : null}
    </div>
  );
}

function SecretForm({ label, known, busy, save }: { label: string; known: boolean; busy: boolean; save: (value: string) => Promise<boolean> }) {
  const [value, setValue] = useState('');
  return (
    <form className="haven-fields a-secret" onSubmit={(e) => { e.preventDefault(); void save(value).then((ok) => { if (ok) setValue(''); }); }}>
      <label>{known ? `Remplacer : ${label}` : label}<input type="password" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Chiffré à l’enregistrement, jamais réaffiché" /></label>
      <button className="btn" disabled={busy || !value}>Enregistrer le secret</button>
    </form>
  );
}

function ConfigForm({ config, tenants, busy, cancel, save }: { config: MlsConfig; tenants: Tenant[]; busy: boolean; cancel: () => void; save: (payload: Record<string, unknown>) => Promise<void> }) {
  const [c, setC] = useState({ ...config, rental: (config.mapping.rental ?? []).join(', '), land: (config.mapping.land ?? []).join(', '),
    active: (config.mapping.statuses?.Actif ?? []).join(', '), pending: (config.mapping.statuses?.['Sous contrat'] ?? []).join(', '), sold: (config.mapping.statuses?.Vendu ?? []).join(', ') });
  const set = (patch: Partial<typeof c>) => setC((before) => ({ ...before, ...patch }));
  const field = (key: 'name' | 'client_id' | 'site_origin' | 'currency' | 'license_reference' | 'rental' | 'land' | 'active' | 'pending' | 'sold', label: string, hint = '') => <label>{label}<input value={c[key]} placeholder={hint} onChange={(e) => set({ [key]: e.target.value })} /></label>;
  const amount = (key: 'own_minutes' | 'saved_minutes' | 'reconcile_hours' | 'quota', label: string, min: number, max: number) => <label>{label}<input type="number" min={min} max={max} value={c[key]} onChange={(e) => set({ [key]: Number(e.target.value) })} /></label>;
  const check = (key: 'replication' | 'shared_catalog' | 'allow_publication' | 'allow_idx_search' | 'allow_ai' | 'allow_indexing', label: string, disabled = false) => <label className="a-check"><input type="checkbox" checked={c[key] && !disabled} disabled={disabled} onChange={(e) => set({ [key]: e.target.checked })} />{label}</label>;
  const demo = c.mode === 'demo', idx = c.api_role === 'idx';
  const submit = (event: FormEvent) => { event.preventDefault(); const { rental, land, active, pending, sold, ...rest } = c; void save({ ...rest, allow_publication: idx && c.allow_publication, allow_idx_search: idx && c.allow_idx_search, allow_indexing: idx && c.allow_indexing, mapping: { ...c.mapping, rental, land, statuses: { Actif: active, 'Sous contrat': pending, Vendu: sold } } }); };
  return (
    <form className="a-config a-config-form" onSubmit={submit}>
      <h4>{config.id ? `Modifier ${config.name}` : 'Nouveau MLS'}</h4>
      <div className="haven-fields">
        {field('name', 'Nom', 'Flexmls Columbus')}
        <label>Environnement<select value={c.mode} onChange={(e) => set({ mode: e.target.value as MlsConfig['mode'], ...(e.target.value === 'demo' ? { adapter: 'spark', auth_method: 'oidc' } : {}) })}>{Object.entries(MODES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        {!demo ? <>
          <label>API<select value={c.adapter} onChange={(e) => set({ adapter: e.target.value as MlsConfig['adapter'] })}><option value="spark">Spark API</option><option value="reso">RESO Web API</option></select></label>
          <label>Authentification<select value={c.auth_method} onChange={(e) => set({ auth_method: e.target.value as MlsConfig['auth_method'] })}><option value="oidc">Compte de chaque agent (OpenID)</option><option value="token">Jeton d’accès d’un seul agent</option></select></label>
          {c.auth_method === 'oidc' ? field('client_id', 'Client ID') : null}
        </> : null}
        {demo || c.auth_method === 'oidc' ? field('site_origin', 'Adresse de HAVEN', 'https://app.exemple.com') : null}
        <label>Rôle de la clé (accordé par FBS)<select value={c.api_role} onChange={(e) => set({ api_role: e.target.value as MlsConfig['api_role'] })}><option value="private">Private : usage interne, jamais public</option><option value="idx">IDX : affichage public</option><option value="vow">VOW</option></select></label>
        {field('currency', 'Devise', 'USD')}
        {amount('own_minutes', 'Annonces de l’agent (minutes)', 5, 1440)}{amount('saved_minutes', 'Annonces suivies (minutes)', 5, 1440)}{amount('reconcile_hours', 'Contrôle complet (heures)', 1, 20)}{amount('quota', 'Requêtes par 5 minutes', 10, 100000)}
        {!demo ? <>{field('rental', 'Codes PropertyType de location', 'F, G')}{field('land', 'Codes PropertyType de terrain', 'C')}
          {field('active', 'Statuts MLS « Actif »', 'Active')}{field('pending', 'Statuts MLS « Sous contrat »', 'Pending')}{field('sold', 'Statuts MLS « Vendu »', 'Closed')}</> : null}
        {field('license_reference', 'Référence de l’accord MLS', 'Contrat n°…')}
        <label>Fin de l’accord<input type="date" value={c.license_until ?? ''} onChange={(e) => set({ license_until: e.target.value || null })} /></label>
        <Agents tenants={tenants} chosen={c.tenants} set={(ids) => set({ tenants: ids })} />
      </div>
      <p className="small muted">Aucun agent choisi : configuration ouverte à tous (impossible en démonstration).{!demo && c.auth_method === 'oidc' && c.site_origin ? ` Adresse de retour à déclarer chez FBS : ${c.site_origin.replace(/\/+$/, '')}/api/mls/callback` : ''}</p>
      <fieldset><legend>Droits accordés par écrit par le MLS</legend>
        {check('allow_publication', 'Publier les annonces de l’agent sur son site (clé IDX)', !idx)}
        {check('allow_idx_search', 'Rechercher dans tout le MLS sur le site public (clé IDX)', !idx)}
        {check('allow_indexing', 'Laisser Google indexer les pages qui montrent des annonces MLS (clé IDX)', !idx)}
        {check('allow_ai', 'Utiliser les données MLS avec l’assistant IA')}
        {check('replication', 'Réplication (sinon copie limitée à 24 heures)')}
        {check('shared_catalog', 'Partager une même copie entre agents')}
      </fieldset>
      <div className="haven-actions"><button className="btn primary" disabled={busy}>Enregistrer la configuration</button><button type="button" className="btn" onClick={cancel}>Annuler</button></div>
    </form>
  );
}
