'use client';

import { useEffect, useRef, useState } from 'react';
import { available, eligible, type Model } from '../core/catalog';
import { createDraft, editorialViews, fonts, mediaURL, previewURL, views, type AgentContext, type EditorialView, type Entry, type SiteConfig, type View } from '../core/demo';
import { previewKey } from '../core/public-site';

const settings = {
  enabled: 'Site visible', contact: 'Contacts et newsletter', visits: 'Demandes de visite', sellers: 'Estimations',
  autoTask: 'Tâche à chaque demande', showPhone: 'Afficher le téléphone', showEmail: 'Afficher l’adresse email',
} as const;
const devices = { Bureau: 1280, Tablette: 768, Mobile: 390 };
const identity = { title: 'Nom du site', tagline: 'Titre du hero', bio: 'Présentation', logo: 'URL du logo', heroImage: 'Image du hero', heroVideo: 'Vidéo du hero', seoTitle: 'Titre SEO', seoDescription: 'Description SEO' } as const;

export function StudioPanel({ context }: { context: AgentContext }) {
  const [stored, setStored] = useState<{ draft?: SiteConfig; published?: SiteConfig; history: { id: string; date: string; site: SiteConfig }[] }>({ history: [] });
  const [models, setModels] = useState<Model[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState(() => createDraft(context));
  const [tab, setTab] = useState('Modèles');
  const [device, setDevice] = useState<keyof typeof devices>('Bureau');
  const [view, setView] = useState<EditorialView>('home');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [message, setMessage] = useState('');
  const [url, setURL] = useState('');
  const [previewModel, setPreviewModel] = useState<SiteConfig | null>(null);
  const [token] = useState(() => crypto.randomUUID());
  const frame = useRef<HTMLIFrameElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1280);
  useEffect(() => {
    fetch('/api/website/studio').then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Catalogue indisponible.');
      setModels(data.models);
      const next = { draft: data.draft ?? undefined, published: data.published ?? undefined, history: data.history ?? [] };
      setStored(next);
      setDraft(next.draft ?? next.published ?? createDraft(context));
    }).catch(error => setMessage(error instanceof Error ? error.message : 'Chargement impossible.')).finally(() => setLoading(false));
  }, [context.tenant]);
  const set = <K extends keyof SiteConfig>(name: K, value: SiteConfig[K]) => {
    setPreviewModel(null);
    setDraft(old => ({ ...old, [name]: value }));
  };

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin === location.origin && event.source === frame.current?.contentWindow && event.data?.type === 'haven-content')
        setEntries(event.data.entries);
    };
    window.addEventListener('message', receive);
    return () => { window.removeEventListener('message', receive); sessionStorage.removeItem(previewKey(token)); };
  }, [token]);

  useEffect(() => {
    const node = viewport.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(previewKey(token), JSON.stringify({ tenant: context.tenant, site: previewModel ?? draft }));
      setURL(previewURL(context.tenant, token, view) + '&r=' + crypto.randomUUID());
    } catch { setMessage('L’aperçu dépasse l’espace de stockage disponible.'); }
  }, [draft, previewModel, context.tenant, token, view]);

  async function persist(publish: boolean) {
    setSaving(true);
    try {
      const response = await fetch('/api/website/studio', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: publish ? 'publish' : 'draft', draft }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Enregistrement impossible.');
      const refreshed = await fetch('/api/website/studio').then(r => r.json());
      setStored({ draft: refreshed.draft ?? undefined, published: refreshed.published ?? undefined, history: refreshed.history ?? [] });
      setMessage(publish ? 'Site publié sur votre vitrine.' : 'Brouillon enregistré dans Supabase.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Enregistrement impossible.'); }
    finally { setSaving(false); }
  }

  return <section className="haven-studio card pad">
    <div className="haven-studio-head"><div><h2>Studio du site</h2><p>{context.plan} · {stored.published ? 'Version publiée' : 'Site d’origine actif'}</p></div>
      <button className="btn" disabled={saving || loading} onClick={() => void persist(false)}>Enregistrer le brouillon</button>
      <button className="btn primary" disabled={saving || loading} onClick={() => void persist(true)}>Publier</button>
    </div>
    <p role="status">{message}</p>
    <nav aria-label="Studio" className="haven-actions">{['Modèles', 'Identité et SEO', 'Pages et médias', 'Navigation', 'Paramètres', 'Historique'].map(item =>
      <button className={'btn ' + (item === tab ? 'primary' : '')} key={item} onClick={() => setTab(item)}>{item}</button>)}</nav>
    {tab === 'Modèles' && <div className="haven-catalog">{models.flatMap(model => {
      const version = available(model);
      if (!version) return [];
      const allowed = eligible(context.plan, version.minimum);
      const variant = { ...draft, model: model.id, version };
      return <article className="card pad" key={model.id}><h3>{model.name}</h3><p>{model.description}</p><p>{version.minimum} · v{version.number}</p>
        <div className="haven-actions"><button className="btn" onClick={() => setPreviewModel(variant)}>Prévisualiser {model.name}</button>
          <button className="btn primary" disabled={!allowed} aria-pressed={draft.model === model.id && draft.version.number === version.number}
            aria-describedby={!allowed ? `model-plan-${model.id}` : undefined}
            onClick={() => { setPreviewModel(null); setDraft(variant); }}>Choisir {model.name}</button></div>
        {!allowed && <p id={`model-plan-${model.id}`} className="small muted">Réservé à l’offre {version.minimum}. Votre offre actuelle est {context.plan}. Vous pouvez prévisualiser ce modèle avant de changer d’offre.</p>}</article>;
    })}</div>}
    {tab === 'Identité et SEO' && <div className="haven-fields">
      {Object.entries(identity).map(([field, label]) => {
        const name = field as keyof typeof identity;
        const isMedia = ['logo', 'heroImage', 'heroVideo'].includes(name);
        return <label key={name}>{label}<input maxLength={isMedia ? 2048 : 500} value={draft[name]} onChange={event => set(name, event.target.value)} />
          {isMedia && draft[name] && !mediaURL(draft[name]) && <small>Entrez une URL HTTP ou HTTPS valide.</small>}</label>;
      })}
      {([['accent', 'Accent'], ['background', 'Fond'], ['foreground', 'Texte']] as const).map(([field, label]) =>
        <label key={field}>{label} (#RRGGBB)<input value={draft[field]} maxLength={7} onChange={event => set(field, event.target.value)} /></label>)}
      <label>Police<select value={draft.font} onChange={event => set('font', event.target.value)}><option value="">Police du modèle</option>{fonts.map(font => <option key={font}>{font}</option>)}</select></label>
    </div>}
    {tab === 'Pages et médias' && <div className="haven-fields haven-content">
      <label>Page<select value={view} onChange={event => setView(event.target.value as EditorialView)}>{editorialViews.map(item => <option key={item}>{item}</option>)}</select></label>
      {entries.map(entry => <label key={entry.key}>{entry.label}
        <textarea rows={2} placeholder={entry.value} maxLength={2048} value={draft.content[entry.key] ?? ''} onChange={event => {
          const content = { ...draft.content };
          if (event.target.value) content[entry.key] = event.target.value; else delete content[entry.key];
          set('content', content);
        }} /></label>)}
    </div>}
    {tab === 'Navigation' && <div className="haven-fields">
      {draft.navigation.map((item, index) => <div key={index} className="haven-nav-row">
        <select aria-label="Page du lien" value={item.view} onChange={event => set('navigation', draft.navigation.map((link, i) => i === index ? { ...link, view: event.target.value as View } : link))}>{views.map(page => <option key={page}>{page}</option>)}</select>
        <input aria-label="Libellé du lien" maxLength={60} value={item.label} onChange={event => set('navigation', draft.navigation.map((link, i) => i === index ? { ...link, label: event.target.value } : link))} />
        <button className="btn" aria-label="Monter le lien" disabled={index === 0} onClick={() => { const items = [...draft.navigation]; [items[index - 1], items[index]] = [items[index], items[index - 1]]; set('navigation', items); }}>↑</button>
        <button className="btn" onClick={() => set('navigation', draft.navigation.filter((_, i) => i !== index))}>Retirer</button>
      </div>)}
      <button className="btn" disabled={draft.navigation.length >= 15} onClick={() => set('navigation', [...draft.navigation, { view: 'home', label: 'Accueil' }])}>Ajouter un lien</button>
      <button className="btn" onClick={() => set('navigation', [])}>Rétablir le menu d’origine</button>
    </div>}
    {tab === 'Paramètres' && <div className="haven-fields">
      {Object.entries(settings).map(([key, label]) => {
        const field = key as keyof typeof settings;
        return <label key={field}>{label}<select value={draft.settings[field] === undefined ? '' : String(draft.settings[field])} onChange={event => {
          const config = { ...draft.settings };
          if (!event.target.value) delete config[field]; else config[field] = event.target.value === 'true';
          set('settings', config);
        }}><option value="">Hériter du CRM</option><option value="true">Oui</option><option value="false">Non</option></select></label>;
      })}
    </div>}
    {tab === 'Historique' && <ul>{stored.history.map(({ id, date, site }) => <li key={id}>{site.model} v{site.version.number} · {new Date(date).toLocaleString('fr-FR')}
      <button className="btn" onClick={() => { setDraft(site); setPreviewModel(null); setMessage('Version restaurée dans le brouillon. Publiez pour la remettre en ligne.'); }}>Restaurer dans le brouillon</button></li>)}</ul>}
    <div className="haven-preview">
      <div className="haven-actions">{Object.keys(devices).map(item => <button key={item} className="btn" aria-pressed={device === item} onClick={() => setDevice(item as keyof typeof devices)}>{item}</button>)}
        {previewModel && <button className="btn" onClick={() => setPreviewModel(null)}>Revenir au brouillon</button>}</div>
      <div className="haven-preview-scroll" ref={viewport}>
        {url && <div style={{ height: Math.min(1, width / devices[device]) * 680 }}>
          <iframe ref={frame} title="Aperçu du site" src={url} style={{
            width: devices[device], transform: `scale(${Math.min(1, width / devices[device])})`, transformOrigin: 'top left',
          }} />
        </div>}
      </div>
    </div>
  </section>;
}
