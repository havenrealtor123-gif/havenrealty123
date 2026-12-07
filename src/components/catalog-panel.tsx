'use client';

import { useCallback, useEffect, useState } from 'react';
import { layouts, plans, sections, type Layout, type Plan, type Section } from '../core/catalog';
import type { AdminContext } from '../core/demo';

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

export function CatalogPanel(_props: { context: AdminContext }) {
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
      setMessage(ok);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Action refusée.');
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const model = models.find((item) => item.id === id);
    const key = model?.id ?? name.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!key || (!model && models.some((item) => item.id === key))) { setMessage('Choisissez un nom de modèle unique.'); return; }
    if (model) {
      await act('template.version', { template_id: model.id, layout, minimum, order }, 'Nouvelle version créée.');
    } else {
      await act('template.create', { id: key, name: name.trim(), description: description.trim(), layout, minimum, order }, 'Modèle créé.');
      setName(''); setDescription('');
    }
    setOrder([]);
  }

  if (loading) {
    return <section className="card pad haven-studio"><h1>Modèles de sites web</h1><p role="status">Chargement…</p></section>;
  }
  if (loadError) {
    return <section className="card pad haven-studio"><h1>Modèles de sites web</h1><p role="alert">{loadError}</p><button className="btn" onClick={() => { setLoading(true); void reload(); }}>Réessayer</button></section>;
  }

  return <section className="card pad haven-studio">
    <h1>Modèles de sites web</h1>
    <p role="status">{message}</p>
    <form className="haven-fields" onSubmit={submit}>
      <label>Catalogue<select value={id} onChange={event => setId(event.target.value)}><option value="">Nouveau modèle</option>{models.map(model => <option value={model.id} key={model.id}>{model.name}</option>)}</select></label>
      {!id && <><label>Nom<input required maxLength={60} value={name} onChange={event => setName(event.target.value)} /></label><label>Description<input required maxLength={160} value={description} onChange={event => setDescription(event.target.value)} /></label></>}
      <label>Rendu installé<select value={layout} onChange={event => setLayout(event.target.value as Layout)}>{layouts.map(item => <option key={item}>{item}</option>)}</select></label>
      <label>Offre minimale<select value={minimum} onChange={event => setMinimum(event.target.value as Plan)}>{plans.map(plan => <option key={plan}>{plan}</option>)}</select></label>
      <label>Sections prioritaires, dans l’ordre choisi<select value="" onChange={event => { if (event.target.value) setOrder([...order, event.target.value as Section]); }}>
        <option value="">Ajouter une section</option>{sections.filter(item => !order.includes(item)).map(item => <option key={item}>{item}</option>)}</select></label>
      <div className="haven-actions">{order.map(item => <button key={item} type="button" className="btn" onClick={() => setOrder(order.filter(section => section !== item))}>{item} ×</button>)}</div>
      <button className="btn primary">Créer le brouillon</button>
    </form>
    <div className="haven-catalog">{models.map(model =>
      <article className="card pad" key={model.id}><h2>{model.name}</h2><p>{model.description}</p><p>{model.usedBy.length} site(s) · {model.usedBy.join(', ')}</p>
        <ul>{[...model.versions].reverse().map(version => <li key={version.number}>v{version.number} · {version.layout} · {version.minimum} · {version.status} · {version.usedBy.length} site(s)
          <div className="haven-actions">{version.status !== 'Publié' && <button className="btn primary" onClick={() => act('template.publish', { template_id: model.id, version: version.number }, 'Version publiée.')}>Publier v{version.number}</button>}
            {version.status !== 'Archivé' && <button className="btn" onClick={() => act('template.archive', { template_id: model.id, version: version.number }, 'Version archivée.')}>Archiver v{version.number}</button>}</div>
        </li>)}</ul></article>)}
    </div>
  </section>;
}
