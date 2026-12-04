'use client';

import { useState } from 'react';
import { layouts, plans, sections, type Layout, type Model, type Plan, type Section, type Status, type Version } from '../core/catalog';
import { catalogKey, getCatalog, getStudio, type AdminContext } from '../core/demo';

export function CatalogPanel({ context }: { context: AdminContext }) {
  const [models, setModels] = useState(getCatalog);
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [layout, setLayout] = useState<Layout>('prestige');
  const [minimum, setMinimum] = useState<Plan>('Standard');
  const [order, setOrder] = useState<Section[]>([]);
  const [message, setMessage] = useState('');

  function keep(next: Model[], action: string, target: string) {
    if (JSON.stringify(getCatalog()) !== JSON.stringify(models)) {
      setMessage('Le catalogue a été modifié dans un autre onglet. Rechargez la page.');
      return;
    }
    try {
      localStorage.setItem(catalogKey, JSON.stringify(next));
      try { context.audit(action, target); }
      catch (error) {
        localStorage.setItem(catalogKey, JSON.stringify(models));
        throw error;
      }
      setModels(next);
      setMessage('Catalogue enregistré.');
    } catch { setMessage('Le catalogue ou son audit n’a pas pu être enregistré.'); }
  }

  function update(model: Model, version: Version, status: Status) {
    keep(models.map(item => item.id === model.id ? {
      ...item, versions: item.versions.map(row => row.number === version.number ? { ...row, status } : row),
    } : item), 'Modèle · ' + status, model.name + ' v' + version.number);
  }

  return <section className="card pad haven-studio">
    <h1>Modèles de sites web</h1>
    <p role="status">{message}</p>
    <form className="haven-fields" onSubmit={event => {
      event.preventDefault();
      const model = models.find(item => item.id === id);
      const key = model?.id ?? name.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      if (!key || (!model && models.some(item => item.id === key))) { setMessage('Choisissez un nom de modèle unique.'); return; }
      const version: Version = { number: (model?.versions.at(-1)?.number ?? 0) + 1, layout, minimum, order, date: new Date().toISOString(), status: 'Brouillon' };
      keep(model ? models.map(item => item === model ? { ...item, versions: [...item.versions, version] } : item)
        : [...models, { id: key, name: name.trim(), description: description.trim(), versions: [version] }], 'Modèle · nouvelle version', key);
    }}>
      <label>Catalogue<select value={id} onChange={event => setId(event.target.value)}><option value="">Nouveau modèle</option>{models.map(model => <option value={model.id} key={model.id}>{model.name}</option>)}</select></label>
      {!id && <><label>Nom<input required maxLength={60} value={name} onChange={event => setName(event.target.value)} /></label><label>Description<input required maxLength={160} value={description} onChange={event => setDescription(event.target.value)} /></label></>}
      <label>Rendu installé<select value={layout} onChange={event => setLayout(event.target.value as Layout)}>{layouts.map(item => <option key={item}>{item}</option>)}</select></label>
      <label>Offre minimale<select value={minimum} onChange={event => setMinimum(event.target.value as Plan)}>{plans.map(plan => <option key={plan}>{plan}</option>)}</select></label>
      <label>Sections prioritaires, dans l’ordre choisi<select value="" onChange={event => { if (event.target.value) setOrder([...order, event.target.value as Section]); }}>
        <option value="">Ajouter une section</option>{sections.filter(item => !order.includes(item)).map(item => <option key={item}>{item}</option>)}</select></label>
      <div className="haven-actions">{order.map(item => <button key={item} type="button" className="btn" onClick={() => setOrder(order.filter(section => section !== item))}>{item} ×</button>)}</div>
      <button className="btn primary">Créer le brouillon</button>
    </form>
    <div className="haven-catalog">{models.map(model => {
      const usage = context.tenants.filter(tenant => {
        const selected = getStudio(tenant.id).published?.model ?? 'prestige';
        return selected === model.id;
      });
      return <article className="card pad" key={model.id}><h2>{model.name}</h2><p>{model.description}</p><p>{usage.length} site(s) · {usage.map(tenant => tenant.company).join(', ')}</p>
        <ul>{[...model.versions].reverse().map(version => <li key={version.number}>v{version.number} · {version.layout} · {version.minimum} · {version.status}
          <div className="haven-actions">{version.status !== 'Publié' && <button className="btn primary" onClick={() => update(model, version, 'Publié')}>Publier v{version.number}</button>}
            {version.status !== 'Archivé' && <button className="btn" onClick={() => update(model, version, 'Archivé')}>Archiver v{version.number}</button>}</div>
        </li>)}</ul></article>;
    })}</div>
  </section>;
}
