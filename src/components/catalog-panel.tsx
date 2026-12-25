'use client';

import { useCallback, useEffect, useState } from 'react';
import { layouts, plans, sections, type Layout, type Plan, type Section } from '../core/catalog';
import type { AdminContext } from '../core/demo';
import { suggestedTemplateName, templateSlug } from '../lib/templates/import-identity';
import { useConfirm } from './admin-confirm';

type Version = { number: number; layout: Layout; order: Section[]; minimum: Plan; status: string; date: string; usedBy: string[] };
type Model = { id: string; name: string; description: string; versions: Version[]; usedBy: string[] };

async function callMutate(type: string, payload: Record<string, unknown>) {
  const r = await fetch('/api/admin/mutate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type, payload }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Action refusée.');
  return data;
}

const TONES: Record<string, string> = { Publié: 'green', Brouillon: 'amber' };

export function CatalogPanel(_props: { context: AdminContext }) {
  const { ask, window: confirmation } = useConfirm();
  const [models, setModels] = useState<Model[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [layout, setLayout] = useState<Layout>('prestige');
  const [minimum, setMinimum] = useState<Plan>('Standard');
  const [order, setOrder] = useState<Section[]>([]);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const say = (text: string, bad = false) => { setMessage(text); setFailed(bad); };
  const [saving, setSaving] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importName, setImportName] = useState('');
  const [importMode, setImportMode] = useState<'new' | 'version'>('new');
  const [importTarget, setImportTarget] = useState('');
  const [importing, setImporting] = useState(false);

  const reload = useCallback(async () => {
    try {
      const r = await fetch('/api/admin/templates', { headers: { accept: 'application/json' } });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || 'Chargement impossible.');
      setModels(data.templates as Model[]);
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  async function act(type: string, payload: Record<string, unknown>, ok: string) {
    try {
      await callMutate(type, payload);
      await reload();
      say(ok);
      return true;
    } catch (error) {
      say(error instanceof Error ? error.message : 'Action refusée.', true);
      return false;
    }
  }

  async function removeModel(model: Model) {
    if (!(await ask(`Supprimer définitivement ${model.name} et toutes ses versions ?`, 'Cette action est irréversible. Les modèles utilisés par un site ou une révision ne peuvent pas être supprimés.', 'Supprimer'))) return;
    try {
      const result = await callMutate('template.delete', { template_id: model.id });
      await reload();
      if (id === model.id) setId('');
      if (importTarget === model.id) setImportTarget('');
      say(result.warning || `Modèle ${model.name} supprimé.`);
    } catch (error) { say(error instanceof Error ? error.message : 'Suppression impossible.', true); }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    const model = models.find((item) => item.id === id);
    const key = model?.id ?? templateSlug(name);
    if (!key || (!model && models.some((item) => item.id === key))) { say('Choisissez un nom de modèle unique.', true); return; }
    setSaving(true);
    try {
      const saved = model
        ? await act('template.version', { template_id: model.id, layout, minimum, order }, 'Nouvelle version créée.')
        : await act('template.create', { id: key, name: name.trim(), description: description.trim(), layout, minimum, order }, 'Modèle créé.');
      if (saved) {
        if (!model) { setName(''); setDescription(''); }
        setOrder([]);
      }
    } finally {
      setSaving(false);
    }
  }

  async function importTemplate(event: React.FormEvent) {
    event.preventDefault();
    if (!importFile || importing) return;
    const formElement = event.currentTarget as HTMLFormElement;
    setImporting(true);
    try {
      const form = new FormData();
      form.set('file', importFile);
      form.set('mode', importMode);
      form.set('target', importTarget);
      if (importMode === 'new') form.set('name', importName.trim());
      const response = await fetch('/api/admin/templates/package', { method: 'POST', body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Import impossible.');
      await reload();
      say(result.message);
      setImportFile(null);
      setImportName('');
      formElement.reset();
    } catch (error) { say(error instanceof Error ? error.message : 'Import impossible.', true); }
    finally { setImporting(false); }
  }

  const head = <header className="page-head"><div><h1>Modèles de sites web</h1><p>Composez, importez et publiez les modèles proposés aux agents.</p></div></header>;
  if (loading) {
    return <div className="haven-studio">{head}<div className="grid equal" role="status" aria-label="Chargement…"><span className="skeleton-card" /><span className="skeleton-card" /></div></div>;
  }
  if (loadError) {
    return <div className="haven-studio">{head}<section className="card pad a-failure"><p role="alert">{loadError}</p><button className="btn" onClick={() => { setLoading(true); void reload(); }}>Réessayer</button></section></div>;
  }

  return <div className="haven-studio">
    {head}
    <p role="status" className={`a-status ${failed ? 'refused' : ''}`}>{message}</p>
    <div className="grid equal">
      <section className="card pad">
        <div className="card-head"><h2>Composer un modèle</h2></div>
        <form className="haven-fields" onSubmit={submit}>
          <label className="full">Catalogue<select value={id} onChange={event => setId(event.target.value)}><option value="">Nouveau modèle</option>{models.map(model => <option value={model.id} key={model.id}>{model.name}</option>)}</select></label>
          {!id && <><label>Nom<input required maxLength={60} value={name} onChange={event => setName(event.target.value)} /></label><label>Description<input required maxLength={160} value={description} onChange={event => setDescription(event.target.value)} /></label></>}
          <label>Rendu installé<select value={layout} onChange={event => setLayout(event.target.value as Layout)}>{layouts.map(item => <option key={item}>{item}</option>)}</select></label>
          <label>Offre minimale<select value={minimum} onChange={event => setMinimum(event.target.value as Plan)}>{plans.map(plan => <option key={plan}>{plan}</option>)}</select></label>
          <label className="full">Sections prioritaires, dans l’ordre choisi<select value="" onChange={event => { if (event.target.value) setOrder([...order, event.target.value as Section]); }}>
            <option value="">Ajouter une section</option>{sections.filter(item => !order.includes(item)).map(item => <option key={item}>{item}</option>)}</select></label>
          {order.length > 0 && <div className="haven-actions full">{order.map((item, index) => <button key={item} type="button" className="a-chip" aria-label={`Retirer ${item}`} onClick={() => setOrder(order.filter(section => section !== item))}><b>{index + 1}</b>{item} ×</button>)}</div>}
          <div className="a-form-foot full"><button className="btn primary" disabled={saving} aria-busy={saving}>{saving ? 'Création en cours…' : 'Créer le brouillon'}</button></div>
        </form>
      </section>
      <section className="card pad">
        <div className="card-head"><h2>Importer un modèle HAVEN</h2></div>
        <form onSubmit={importTemplate}>
          <p className="small muted">Téléchargez le ZIP complet, décompressez-le et lancez-le avec un serveur local. Modifiez haven-template.json, pages.json, assets/website/custom.css ou les médias, puis recompressez le contenu du dossier. L’import crée un brouillon à vérifier avant publication.</p>
          <div className="haven-fields">
            <label className="full">Archive ZIP HAVEN<input type="file" accept=".zip,application/zip,.html,text/html" required disabled={importing} onChange={event => {
              const file = event.target.files?.[0] ?? null;
              setImportFile(file);
              setImportName(file ? suggestedTemplateName(file.name) : '');
            }} /></label>
            <label>Action<select disabled={importing} value={importMode} onChange={event => setImportMode(event.target.value as 'new' | 'version')}><option value="new">Ajouter un nouveau modèle</option><option value="version">Nouvelle version d’un modèle existant</option></select></label>
            {importMode === 'new' && <><label>Nom du nouveau modèle<input maxLength={60} disabled={importing} value={importName} placeholder="Nom indiqué dans l’archive" onChange={event => setImportName(event.target.value)} aria-describedby="template-import-name-help" /></label><p id="template-import-name-help" className="small muted full">Vous pouvez modifier le nom proposé. Un identifiant disponible sera créé automatiquement, sans remplacer les modèles existants.</p></>}
            {importMode === 'version' && <label>Modèle à faire évoluer<select required disabled={importing} value={importTarget} onChange={event => setImportTarget(event.target.value)}><option value="">Choisir un modèle</option>{models.map(model => <option value={model.id} key={model.id}>{model.name}</option>)}</select></label>}
          </div>
          <div className="a-form-foot"><button className="btn primary" disabled={importing || !importFile} aria-busy={importing}>{importing ? 'Import en cours…' : 'Importer le modèle'}</button></div>
        </form>
      </section>
    </div>
    <div className="haven-catalog">{models.map(model =>
      <article className="card a-model" key={model.id}>
        <div className="a-model-art" aria-hidden="true"><span>{model.name[0]}</span></div>
        <div className="a-model-body">
          <h2>{model.name}</h2><p className="muted">{model.description}</p>
          <p className="small muted">{model.usedBy.length} site(s){model.usedBy.length ? ` · ${model.usedBy.join(', ')}` : ''}</p>
          <ul>{[...model.versions].reverse().map(version => <li key={version.number}>
            <div className="a-version"><strong>v{version.number}</strong><span className="small muted">{version.layout} · {version.minimum} · {version.usedBy.length} site(s)</span><span className={`badge ${TONES[version.status] ?? 'gray'}`}>{version.status}</span></div>
            <div className="haven-actions"><a className="btn small-btn" href={`/api/admin/templates/package?id=${encodeURIComponent(model.id)}&version=${version.number}`}>Télécharger v{version.number}</a>{version.status !== 'Publié' && <button className="btn small-btn primary" onClick={() => act('template.publish', { template_id: model.id, version: version.number }, 'Version publiée.')}>Publier v{version.number}</button>}
              {version.status !== 'Archivé' && <button className="btn small-btn" onClick={() => act('template.archive', { template_id: model.id, version: version.number }, 'Version archivée.')}>Archiver v{version.number}</button>}</div>
          </li>)}</ul>
          <button className="btn ghost danger" type="button" onClick={() => void removeModel(model)}>Supprimer le modèle</button>
        </div>
      </article>)}
    </div>
    {confirmation}
  </div>;
}
