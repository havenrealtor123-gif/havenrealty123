'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { SitePalettePicker } from './site-palette-picker';
import { available, eligible, type Model } from '../core/catalog';
import { createDraft, defaultNavigation, editorialViews, fonts, mediaURL, previewURL, views, type AgentContext, type EditorialView, type Entry, type NavItem, type SiteConfig, type View } from '../core/demo';
import { previewKey } from '../core/public-site';

const settings = {
  enabled: 'Site visible', contact: 'Contacts et newsletter', visits: 'Demandes de visite', sellers: 'Estimations',
  autoTask: 'Tâche à chaque demande', showPhone: 'Afficher le téléphone', showEmail: 'Afficher l’adresse email',
} as const;
const studioSections: Record<string, string> = {
  'Modèles': 'Testez un modèle dans l’aperçu, puis choisissez celui à conserver.',
  'Identité et SEO': 'Présentez votre agence et préparez son affichage dans les moteurs de recherche.',
  'Couleurs': 'Choisissez les couleurs des bandeaux, des cartes et des boutons.',
  'Pages et médias': 'Sélectionnez une page pour modifier ses textes et ses images.',
  'Navigation': 'Organisez les liens et les sous-menus de votre vitrine.',
  'Paramètres': 'Choisissez les coordonnées visibles et les demandes que les visiteurs peuvent envoyer.',
  'Historique': 'Restaurez une publication dans le brouillon pour la vérifier avant de la remettre en ligne.',
};
const devices = { Bureau: 1280, Tablette: 768, Mobile: 390 };
const pageLabels: Record<string, string> = { home: 'Accueil', properties: 'Propriétés', featured: 'Biens en vedette', about: 'À propos', services: 'Services', neighborhoods: 'Quartiers', projects: 'Projets', testimonials: 'Témoignages', blog: 'Blog', faq: 'FAQ', contact: 'Contact', favorites: 'Favoris', privacy: 'Confidentialité' };
const identity = { title: 'Nom du site', tagline: 'Titre du hero', bio: 'Présentation', logo: 'URL du logo', agentPhoto: 'Photo de l’agent', heroImage: 'Image du hero', heroVideo: 'Vidéo du hero', seoTitle: 'Titre SEO', seoDescription: 'Description SEO' } as const;

export function StudioPanel({ context, canEdit = true, livePreview = false }: { context: AgentContext; canEdit?: boolean; livePreview?: boolean }) {
  const [stored, setStored] = useState<{ draft?: SiteConfig; published?: SiteConfig; history: { id: string; date: string; site: SiteConfig }[] }>({ history: [] });
  const [models, setModels] = useState<Model[]>([]);
  const [signedMedia, setSignedMedia] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [draft, setDraft] = useState(() => createDraft(context));
  const [tab, setTab] = useState('Modèles');
  const [device, setDevice] = useState<keyof typeof devices>('Bureau');
  const [view, setView] = useState<EditorialView>('home');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [selectedEntryKey, setSelectedEntryKey] = useState('');
  const [fieldSearch, setFieldSearch] = useState('');
  const [catalogReady, setCatalogReady] = useState(false);
  const [directEdit, setDirectEdit] = useState(false);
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
      setCatalogReady(true);
      setSignedMedia(data.signedMedia ?? {});
      const next = { draft: data.draft ?? undefined, published: data.published ?? undefined, history: data.history ?? [] };
      setStored(next);
      // Saving the colours before the first Studio draft stores only those colours: complete the rest.
      const loaded = Object.assign(createDraft(context), next.draft ?? next.published);
      // Media and theme set in the "Personnalisation" tab live in tenants.website
      // (seeded here as context.website) and are the source of truth; prefer them
      // over any value in the older Studio draft so switching model never drops them.
      setDraft({
        ...loaded,
        primary: loaded.primary || '',
        secondary: loaded.secondary || '',
        navigation: loaded.navigation?.length ? loaded.navigation : structuredClone(defaultNavigation),
        logo: context.website.logo || loaded.logo || '',
        agentPhoto: context.website.agentPhoto || loaded.agentPhoto || '',
        heroImage: context.website.heroImage || loaded.heroImage || '',
        heroVideo: context.website.heroVideo || loaded.heroVideo || '',
        background: context.website.background || loaded.background || '',
        foreground: context.website.foreground || loaded.foreground || '',
        font: context.website.font || loaded.font || '',
      });
      setDirty(false);
    }).catch(error => setMessage(error instanceof Error ? error.message : 'Chargement impossible.')).finally(() => setLoading(false));
  }, [context.tenant]);
  const set = <K extends keyof SiteConfig>(name: K, value: SiteConfig[K]) => {
    setPreviewModel(null);
    setDraft(old => ({ ...old, [name]: value }));
    setDirty(true);
  };
  const updateNavigation = (items: NavItem[]) => set('navigation', items);
  const focusPreviewEntry = (key: string) => {
    frame.current?.contentWindow?.postMessage({ type: 'haven-select-entry', key }, location.origin);
  };

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === 'haven-content') {
        const incoming = (event.data.entries ?? []) as Entry[];
        setEntries(incoming);
        const migrated = incoming.filter(entry => entry.current !== undefined && entry.current !== entry.value);
        if (migrated.length) setDraft(old => {
          const content = { ...old.content };
          let changed = false;
          for (const entry of migrated) {
            if (!Object.hasOwn(content, entry.key)) { content[entry.key] = entry.current!; changed = true; }
          }
          return changed ? { ...old, content } : old;
        });
      }
      if (event.data?.type === 'haven-preview-select-entry' && typeof event.data.key === 'string') {
        setSelectedEntryKey(event.data.key);
        setTab('Pages et médias');
      }
      if (event.data?.type === 'haven-inline-edit' && typeof event.data.key === 'string' && typeof event.data.value === 'string') {
        setPreviewModel(null);
        setDraft(old => ({ ...old, content: { ...old.content, [event.data.key]: event.data.value.slice(0, 2048) } }));
        setDirty(true);
        setTab('Pages et médias');
      }
    };
    window.addEventListener('message', receive);
    return () => { window.removeEventListener('message', receive); sessionStorage.removeItem(previewKey(token)); };
  }, [token]);

  useEffect(() => {
    if (tab !== 'Pages et médias' || !selectedEntryKey) return;
    const field = [...document.querySelectorAll<HTMLTextAreaElement>('[data-haven-editor-key]')]
      .find(node => node.dataset.havenEditorKey === selectedEntryKey);
    if (!field) return;
    field.scrollIntoView({ behavior: 'smooth', block: 'center' });
    field.focus({ preventScroll: true });
  }, [tab, selectedEntryKey, entries]);

  useEffect(() => {
    const node = viewport.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    try {
      const current = previewModel ?? draft;
      sessionStorage.setItem(previewKey(token), JSON.stringify({ tenant: context.tenant, site: { ...current, inlineEdit: directEdit && canEdit, logo: signedMedia[current.logo] || current.logo, agentPhoto: signedMedia[current.agentPhoto] || current.agentPhoto, heroImage: signedMedia[current.heroImage] || current.heroImage, heroVideo: signedMedia[current.heroVideo] || current.heroVideo } }));
      setURL((livePreview ? `/vitrine/${context.tenant}?view=${encodeURIComponent(view.split(':')[0])}&post=&studio=${token}&model=${encodeURIComponent(current.model)}&version=${current.version.number}` : previewURL(context.tenant, token, view)) + '&r=' + crypto.randomUUID());
    } catch { setMessage('L’aperçu dépasse l’espace de stockage disponible.'); }
  }, [draft, previewModel, directEdit, canEdit, livePreview, signedMedia, context.tenant, token, view]);

  async function persist(publish: boolean) {
    if (!canEdit) { setMessage('Vous ne disposez pas des droits pour modifier ce site.'); return; }
    if (['primary', 'secondary', 'accent'].some(key => { const value = draft[key as keyof SiteConfig]; return typeof value === 'string' && value !== '' && !/^#[0-9a-f]{6}$/i.test(value); })) { setTab('Couleurs'); setMessage('Vérifiez les codes couleur avant d’enregistrer.'); return; }
    const invalidMedia = (['logo', 'agentPhoto', 'heroImage', 'heroVideo'] as const).find(key => draft[key] && !mediaURL(draft[key]) && !draft[key].startsWith(`${context.tenant}/site/`));
    if (invalidMedia) { setTab('Identité et SEO'); setMessage('Utilisez une URL HTTPS, un visuel du modèle ou un média importé dans le CRM.'); return; }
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
      setDirty(false);
      setMessage(publish ? 'Site publié sur votre vitrine.' : 'Brouillon enregistré.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Enregistrement impossible.'); }
    finally { setSaving(false); }
  }

  return <section className="haven-studio">
    <div className="haven-studio-head"><div><h2>Studio du site</h2><p>Personnalisez votre vitrine, vérifiez l’aperçu puis publiez.</p></div>
      <span className={'haven-studio-state ' + (dirty ? 'is-dirty' : '')}>{dirty ? 'Modifications non enregistrées' : stored.published ? 'Version publiée' : 'Brouillon prêt'}</span>
      <button className="btn" disabled={saving || loading || !catalogReady || !canEdit || Boolean(previewModel)} onClick={() => void persist(false)}>Enregistrer le brouillon</button>
      <button className="btn primary" disabled={saving || loading || !catalogReady || !canEdit || Boolean(previewModel)} onClick={() => void persist(true)}>{saving ? 'En cours…' : 'Publier le site'}</button>
    </div>
    {message && <p className="haven-studio-message" role="status">{message}</p>}
    {!canEdit && <p className="haven-studio-message">Accès en lecture seule : demandez le rôle éditeur ou propriétaire pour personnaliser le site.</p>}
    <div className="haven-studio-workspace"><div className="haven-studio-editor">
    <nav aria-label="Étapes du Studio" className="haven-studio-tabs">{Object.keys(studioSections).map((item) =>
      <button className={item === tab ? 'active' : ''} aria-current={item === tab ? 'step' : undefined} key={item} onClick={() => setTab(item)}>{item}</button>)}</nav>
    <div className="haven-studio-editor-body"><header className="studio-panel-title"><h3>{tab}</h3><p>{studioSections[tab]}</p></header>
    {tab === 'Modèles' && <div className="haven-catalog">{models.flatMap(model => {
      const version = available(model);
      if (!version) return [];
      const allowed = eligible(context.plan, version.minimum);
      const variant = { ...draft, model: model.id, version };
      return <article className={'haven-model-card ' + (draft.model === model.id ? 'selected' : '')} key={model.id}><div className="haven-model-art"><span>{model.name.slice(0, 1)}</span><small>{version.layout}</small></div><div className="haven-model-body"><div className="haven-model-title"><h3>{model.name}</h3><span>{draft.model === model.id ? 'Sélectionné' : version.minimum}</span></div><p>{model.description}</p><p className="haven-model-version">Version {version.number} · Offre {version.minimum}</p>
        <div className="haven-actions"><button className="btn" onClick={() => setPreviewModel(variant)}>Prévisualiser {model.name}</button>
          <button className="btn primary" disabled={!allowed || !canEdit} aria-pressed={draft.model === model.id && draft.version.number === version.number}
            aria-describedby={!allowed ? `model-plan-${model.id}` : undefined}
            onClick={() => { setPreviewModel(null); setDraft(variant); setDirty(true); }}>Choisir {model.name}</button></div>
        {!allowed && <p id={`model-plan-${model.id}`} className="small muted">Réservé à l’offre {version.minimum}. Votre offre actuelle est {context.plan}.</p>}</div></article>;
    })}</div>}
    {tab === 'Identité et SEO' && <div className="haven-section-stack"><div className="haven-fields">
      {Object.entries(identity).map(([field, label]) => {
        const name = field as keyof typeof identity;
        const isMedia = ['logo', 'agentPhoto', 'heroImage', 'heroVideo'].includes(name);
        return <label key={name} className={name === 'bio' || name === 'seoDescription' ? 'haven-field-wide' : ''}><span>{label}</span>{name === 'bio' || name === 'seoDescription' ? <textarea rows={3} maxLength={name === 'bio' ? 2000 : 200} value={draft[name]} onChange={event => set(name, event.target.value)} disabled={!canEdit} /> : <input maxLength={isMedia ? 2048 : name === 'tagline' ? 180 : 90} value={draft[name]} onChange={event => set(name, event.target.value)} disabled={!canEdit} placeholder={isMedia ? 'URL HTTPS ou chemin d’un média importé' : undefined} />}
          {isMedia && draft[name] && !mediaURL(draft[name]) && !draft[name].startsWith(`${context.tenant}/site/`) && <small>Entrez une URL HTTPS ou utilisez un média importé dans le CRM.</small>}</label>;
      })}
      <div className="haven-studio-tip">Pour remplacer le logo depuis votre ordinateur, <Link href="/website?tab=perso#logo">ouvrir le gestionnaire de médias</Link>. Le nouveau logo sera repris après publication.</div>
      <label><span>Police</span><select value={draft.font} onChange={event => set('font', event.target.value)} disabled={!canEdit}><option value="">Police du modèle</option>{fonts.map(font => <option key={font}>{font}</option>)}</select></label>
    </div></div>}
    {tab === 'Couleurs' && <SitePalettePicker value={{ primary: draft.primary || '', secondary: draft.secondary || '', accent: draft.accent || '' }} disabled={!canEdit} onChange={colors => { setPreviewModel(null); setDraft(old => ({ ...old, ...colors, background: '', foreground: '' })); setDirty(true); }} />}
    {tab === 'Pages et médias' && <div className="haven-fields haven-content">
      <label>Page à modifier<select value={view} onChange={event => setView(event.target.value as EditorialView)}>{editorialViews.map(item => <option key={item} value={item}>{pageLabels[item] ?? ('Article ' + (Number(item.split(':')[1]) + 1))}</option>)}</select></label>
      <label>Rechercher un texte ou un média<input type="search" value={fieldSearch} onChange={event => setFieldSearch(event.target.value)} /></label>
      {Object.entries(entries.filter(entry => entry.label.toLocaleLowerCase('fr').includes(fieldSearch.trim().toLocaleLowerCase('fr'))).reduce<Record<string, Entry[]>>((groups, entry) => {
        const section = entry.section ?? 'Autres contenus';
        (groups[section] ??= []).push(entry);
        return groups;
      }, {})).map(([section, sectionEntries]) => <fieldset className="haven-field-wide" key={section}><legend>{section}</legend>{sectionEntries.map(entry => <label key={entry.key}>{entry.label}
        <textarea data-haven-editor-key={entry.key} rows={2} placeholder={entry.value} maxLength={2048} value={draft.content[entry.key] ?? ''} disabled={!canEdit} onFocus={() => focusPreviewEntry(entry.key)} onChange={event => {
          const content = { ...draft.content };
          if (event.target.value) content[entry.key] = event.target.value; else delete content[entry.key];
          set('content', content);
        }} /></label>)}</fieldset>)}
    </div>}
    {tab === 'Navigation' && <div className="haven-menu-editor">
      {draft.navigation.map((item, index) => <div key={index} className="haven-menu-item"><div className="haven-nav-row">
        <input aria-label={`Libellé du menu ${index + 1}`} maxLength={60} value={item.label} disabled={!canEdit} onChange={event => updateNavigation(draft.navigation.map((link, i) => i === index ? { ...link, label: event.target.value } : link))} />
        <select aria-label={`Destination de ${item.label}`} value={item.view} disabled={!canEdit} onChange={event => updateNavigation(draft.navigation.map((link, i) => i === index ? { ...link, view: event.target.value as View, href: undefined } : link))}>{views.map(page => <option key={page} value={page}>{pageLabels[page] ?? page}</option>)}</select>
        <button className="btn" aria-label={`Monter ${item.label}`} disabled={index === 0 || !canEdit} onClick={() => { const items = [...draft.navigation]; [items[index - 1], items[index]] = [items[index], items[index - 1]]; updateNavigation(items); }}>↑</button>
        <button className="btn" disabled={!canEdit} onClick={() => updateNavigation(draft.navigation.filter((_, i) => i !== index))}>Retirer</button>
      </div>{item.children?.map((child, childIndex) => <div className="haven-nav-row haven-nav-child" key={childIndex}><input aria-label={`Sous-lien ${childIndex + 1} de ${item.label}`} maxLength={60} value={child.label} disabled={!canEdit} onChange={event => updateNavigation(draft.navigation.map((link, i) => i === index ? { ...link, children: link.children?.map((entry, j) => j === childIndex ? { ...entry, label: event.target.value } : entry) } : link))} /><select aria-label={`Destination de ${child.label}`} value={child.href ? `${child.view}|${child.href}` : child.view} disabled={!canEdit} onChange={event => { const [nextView, href] = event.target.value.split('|'); updateNavigation(draft.navigation.map((link, i) => i === index ? { ...link, children: link.children?.map((entry, j) => j === childIndex ? { ...entry, view: nextView as View, href } : entry) } : link)); }}>{views.map(page => <option key={page} value={page}>{pageLabels[page] ?? page}</option>)}<option value="properties|transaction=Vente">Propriétés · Acheter</option><option value="properties|transaction=Location">Propriétés · Louer</option><option value="properties|layout=list">Propriétés · Vue liste</option></select><button className="btn" disabled={!canEdit} onClick={() => updateNavigation(draft.navigation.map((link, i) => i === index ? { ...link, children: link.children?.filter((_, j) => j !== childIndex) } : link))}>Retirer</button></div>)}{item.children && <button className="btn ghost" disabled={!canEdit} onClick={() => updateNavigation(draft.navigation.map((link, i) => i === index ? { ...link, children: [...(link.children ?? []), { view: 'home', label: 'Nouveau lien' }] } : link))}>+ Sous-lien</button>}</div>)}
      <div className="haven-actions"><button className="btn" disabled={draft.navigation.length >= 15 || !canEdit} onClick={() => updateNavigation([...draft.navigation, { view: 'home', label: 'Nouveau lien' }])}>Ajouter un lien</button>
      <button className="btn" disabled={!canEdit} onClick={() => updateNavigation(structuredClone(defaultNavigation))}>Rétablir le menu d’origine</button></div>
    </div>}
    {tab === 'Paramètres' && <div className="haven-fields">
      {Object.entries(settings).map(([key, label]) => {
        const field = key as keyof typeof settings;
        return <label key={field}>{label}<select value={draft.settings[field] === undefined ? '' : String(draft.settings[field])} disabled={!canEdit} onChange={event => {
          const config = { ...draft.settings };
          if (!event.target.value) delete config[field]; else config[field] = event.target.value === 'true';
          set('settings', config);
        }}><option value="">Hériter du CRM</option><option value="true">Oui</option><option value="false">Non</option></select></label>;
      })}
    </div>}
    {tab === 'Historique' && <ul>{!stored.history.length && <li>Aucune publication enregistrée pour le moment.</li>}{stored.history.map(({ id, date, site }) => <li key={id}>{site.model} v{site.version.number} · {new Date(date).toLocaleString('fr-FR')}
      <button className="btn" disabled={!canEdit} onClick={() => { setDraft(site); setPreviewModel(null); setDirty(true); setMessage('Version restaurée dans le brouillon. Publiez pour la remettre en ligne.'); }}>Restaurer dans le brouillon</button></li>)}</ul>}
    </div></div><div className="haven-preview">
      <div className="haven-preview-heading"><div><span className="haven-studio-kicker">APERÇU EN DIRECT</span><h3>{previewModel ? 'Modèle en prévisualisation' : 'Votre site'}</h3></div><span>{device}</span></div>
      <div className="haven-actions">{Object.keys(devices).map(item => <button key={item} className="btn" aria-pressed={device === item} onClick={() => setDevice(item as keyof typeof devices)}>{item}</button>)}
        <button className="btn" aria-pressed={directEdit} disabled={!canEdit} onClick={() => setDirectEdit(!directEdit)}>{directEdit ? 'Terminer la modification' : 'Modifier les textes ici'}</button>
        {previewModel && <button className="btn" onClick={() => setPreviewModel(null)}>Revenir au brouillon</button>}</div>
      <div className="haven-preview-scroll" ref={viewport}>
        {url && <div style={{ height: Math.min(1, width / devices[device]) * 680 }}>
          <iframe ref={frame} title="Aperçu du site" src={url} style={{
            width: devices[device], transform: `scale(${Math.min(1, width / devices[device])})`, transformOrigin: 'top left',
          }} />
        </div>}
      </div>
    </div></div>
  </section>;
}
