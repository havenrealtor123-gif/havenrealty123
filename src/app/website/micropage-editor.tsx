'use client';

import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Card } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { FEATURED_DEFAULT, FEATURED_MAX, SOCIALS, TESTIMONIALS_MAX, whatsappLink, type AreaSetting, type MicropageContent, type MicropageLayout, type Testimonial } from '../../core/micropage';
import { themeVars, type MicropageTheme } from '../../core/micropage-theme';
import { publishMicropage, saveMicropage, saveMicropageTheme, uploadHandoverPhoto, uploadMicropageMedia } from './micropage-actions';
import { HandoversCard } from './handovers-card';
import { PaletteCard } from './micropage-palette';
import { SwitchSite } from './switch-site';

type Model = { id: string; name: string; description: string; layout: string; minimum: string; available: boolean };
type AreaRow = { key: string; name: string; count: number; fallback: string };

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return <div className="form-field"><label htmlFor={id}>{label}</label>{children}{hint ? <span className="tiny muted">{hint}</span> : null}</div>;
}

export function MicropageEditor({ tenant, canEdit, online, publishedAt, initial, pending: initiallyPending, media, models, fonts, listings, areas }: {
  tenant: string; canEdit: boolean; online: boolean; publishedAt: string | null; initial: MicropageContent; pending: boolean;
  media: Record<string, string>; models: Model[]; fonts: string; listings: { id: string; title: string; place: string }[]; areas: AreaRow[];
}) {
  const router = useRouter();
  const [content, setContent] = useState(initial);
  const [urls, setUrls] = useState(media);
  const [dirty, setDirty] = useState(false);
  const [changed, setChanged] = useState(initiallyPending);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [device, setDevice] = useState<'mobile' | 'desktop'>('mobile');
  const [refreshed, setRefreshed] = useState(0);
  const [busy, start] = useTransition();
  const edits = useRef(0);
  const [savedTheme, setSavedTheme] = useState(initial.theme);
  const [themeMessage, setThemeMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const painted = useRef<string[]>([]);

  const set = (patch: Partial<MicropageContent>) => { edits.current += 1; setContent((value) => ({ ...value, ...patch })); setDirty(true); setMessage(null); };
  const themeChanged = JSON.stringify(content.theme) !== JSON.stringify(savedTheme);
  const unsaved = dirty || themeChanged;
  const setTheme = (theme: MicropageTheme) => { setThemeMessage(null); setContent((value) => ({ ...value, theme })); };
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  const send = (publish: boolean) => start(async () => {
    const version = edits.current;
    try {
      const result = await (publish ? publishMicropage : saveMicropage)(tenant, content);
      if (!result.ok) { setMessage({ ok: false, text: result.error }); return; }
      // Copied media get a new path: keep showing them without another round trip.
      setUrls((known) => ({ ...known, [result.content.photo]: known[result.content.photo] ?? known[content.photo], [result.content.cover]: known[result.content.cover] ?? known[content.cover] }));
      if (edits.current === version) { setContent((now) => ({ ...result.content, theme: now.theme })); setDirty(false); }
      setSavedTheme(result.content.theme); setThemeMessage(null);
      setChanged(!publish);
      setConfirming(false);
      setRefreshed((n) => n + 1);
      setMessage({ ok: true, text: publish ? 'Votre micropage est en ligne.' : 'Brouillon enregistré. Rien n’a changé en ligne.' });
      if (publish) router.refresh();
    } catch { setMessage({ ok: false, text: 'Connexion impossible. Réessayez.' }); }
  });

  const saveTheme = () => start(async () => {
    try {
      const result = await saveMicropageTheme(tenant, content);
      if (!result.ok) { setThemeMessage({ ok: false, text: result.error }); return; }
      setSavedTheme(result.content.theme);
      setThemeMessage({ ok: true, text: online ? 'Palette enregistrée. Elle est visible sur votre site.' : 'Palette enregistrée. Elle sera visible dès que votre micropage sera en ligne.' });
    } catch { setThemeMessage({ ok: false, text: 'Connexion impossible. Réessayez.' }); }
  });

  const upload = (file: File | undefined, apply: (path: string) => void) => {
    if (!file) return;
    const data = new FormData();
    data.set('tenant', tenant); data.set('file', file);
    start(async () => {
      try {
        const result = await uploadMicropageMedia(data);
        if (!result.ok) { setMessage({ ok: false, text: result.error }); return; }
        setUrls((known) => ({ ...known, [result.path]: result.url }));
        apply(result.path);
      } catch { setMessage({ ok: false, text: 'Téléversement impossible. L’image doit faire moins de 8 Mo.' }); }
    });
  };
  const sendPhotos = (files: (() => Promise<File>)[], added: (path: string) => void, progress: (done: number) => void) => start(async () => {
    try {
      for (const [index, file] of files.entries()) {
        const data = new FormData();
        data.set('tenant', tenant); data.set('file', await file());
        const result = await uploadHandoverPhoto(data);
        if (!result.ok) { setMessage({ ok: false, text: result.error }); break; }
        setUrls((known) => ({ ...known, [result.path]: result.url }));
        added(result.path);
        progress(index + 1);
      }
    } catch { setMessage({ ok: false, text: 'Téléversement impossible. Réessayez.' }); }
    progress(files.length);
  });
  const picker = (label: string, path: string, fallback: string, apply: (path: string) => void) => (
    <div className="mpe-media">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <span>{urls[path] || fallback ? <img src={urls[path] || fallback} alt="" /> : <Ico name="image" />}</span>
      <label className="btn small-btn">{path ? 'Remplacer' : 'Choisir'}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" aria-label={label} disabled={!canEdit || busy}
        onChange={(event) => { upload(event.target.files?.[0], apply); event.target.value = ''; }} /></label>
      {path ? <button type="button" className="btn small-btn" onClick={() => apply('')}>Retirer</button> : null}
    </div>
  );

  // Areas come from the published listings; settings of areas without any are kept.
  const order = areas.map((area) => ({ ...area, setting: content.areas.find((item) => item.key === area.key) }))
    .map((area, index) => ({ ...area, rank: content.areas.findIndex((item) => item.key === area.key), index }))
    .sort((a, b) => (a.rank < 0 ? 999 + a.index : a.rank) - (b.rank < 0 ? 999 + b.index : b.rank));
  const setAreas = (rows: AreaSetting[]) => set({ areas: [...rows, ...content.areas.filter((item) => !rows.some((row) => row.key === item.key))] });
  const rows: AreaSetting[] = order.map((area) => ({ key: area.key, image: area.setting?.image ?? '', hidden: area.setting?.hidden ?? false }));
  const patchArea = (key: string, patch: Partial<AreaSetting>) => setContent((value) => {
    const current = areas.map((area) => value.areas.find((item) => item.key === area.key) ?? { key: area.key, image: '', hidden: false });
    const all = [...value.areas, ...current.filter((item) => !value.areas.includes(item))];
    return { ...value, areas: all.map((item) => (item.key === key ? { ...item, ...patch } : item)) };
  });
  const touchArea = (key: string, patch: Partial<AreaSetting>) => { set({}); patchArea(key, patch); };
  const move = (index: number, step: number) => { const next = [...rows]; [next[index], next[index + step]] = [next[index + step], next[index]]; setAreas(next); };

  const quote = (index: number, patch: Partial<Testimonial>) => set({ testimonials: content.testimonials.map((item, i) => (i === index ? { ...item, ...patch } : item)) });
  const visibleFeatured = content.featured.filter((id) => listings.some((item) => item.id === id));
  const pick = (id: string) => set({ featured: visibleFeatured.includes(id) ? visibleFeatured.filter((item) => item !== id) : [...visibleFeatured, id] });
  const model = models.find((item) => item.id === content.templateId) ?? models[0];
  const preview = `/vitrine/${tenant}?apercu=micropage&modele=${model.layout}`;
  /** Paints the choices being made on the preview, before anything is saved. */
  const paint = () => {
    const page = frame.current?.contentDocument?.querySelector<HTMLElement>('.mp');
    if (!page) return;
    const vars = themeVars(model.layout as MicropageLayout, content.theme);
    for (const name of new Set([...painted.current, ...Array.from(page.style).filter((name) => name.startsWith('--'))])) page.style.removeProperty(name);
    for (const [name, value] of Object.entries(vars)) page.style.setProperty(name, value);
    painted.current = Object.keys(vars);
    if (content.theme.font) page.dataset.font = content.theme.font; else delete page.dataset.font;
  };
  useEffect(paint);
  const state = dirty ? 'Modifications non enregistrées' : !publishedAt && !online ? 'Brouillon, jamais publié' : changed ? 'Brouillon différent de la version publiée' : 'Tout est publié';

  return (
    <div className="mpe">
      <div className="card pad mpe-bar">
        <div>
          <div className="inline">{online ? <Badge tone="green">En ligne</Badge> : <Badge>Hors ligne</Badge>}<span className="small muted">{state}</span></div>
          {message ? <p className={`form-msg ${message.ok ? 'ok' : 'error'}`} role={message.ok ? 'status' : 'alert'}>{message.text}</p> : null}
        </div>
        {canEdit ? (
          <div className="inline">
            {!online && publishedAt ? <SwitchSite tenant={tenant} kind="micropage" label="Remettre en ligne" /> : null}
            <button type="button" className="btn" disabled={busy} aria-busy={busy} onClick={() => send(false)}>{busy ? 'Patientez…' : 'Enregistrer le brouillon'}</button>
            <button type="button" className="btn primary" disabled={busy || !model.available} onClick={() => (online ? send(true) : setConfirming(true))}>Publier la micropage</button>
          </div>
        ) : <span className="small muted">Lecture seule</span>}
        {confirming ? (
          <div className="mpe-confirm" role="alertdialog" aria-label="Confirmer la publication">
            <p>La micropage remplacera votre site web complet à la même adresse. Le site complet est conservé et pourra être remis en ligne.</p>
            <div className="inline"><button type="button" className="btn primary" disabled={busy} onClick={() => send(true)}>Confirmer</button><button type="button" className="btn ghost" onClick={() => setConfirming(false)}>Annuler</button></div>
          </div>
        ) : null}
      </div>

      <div className="mpe-grid">
        <fieldset className="stack mpe-form" disabled={!canEdit}>
          <Card title="Modèle" sub="Vos textes et vos biens restent les mêmes d’un modèle à l’autre.">
            <div className="mpe-models" role="radiogroup" aria-label="Modèle de micropage">
              {models.map((item) => (
                <label key={item.id} className="mpe-model is-choice">
                  <input type="radio" name="mpe-model" checked={item.id === model.id} disabled={!item.available} onChange={() => set({ templateId: item.id })} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/assets/micropage/${item.layout}.webp`} alt="" />
                  <strong>{item.name}</strong>
                  {item.description ? <span className="small muted">{item.description}</span> : null}
                  {item.available ? null : <Badge>Offre {item.minimum}</Badge>}
                </label>
              ))}
            </div>
          </Card>

          <Card title="Présentation">
            <div className="stack">
              <Field id="mpe-name" label="Nom affiché"><input id="mpe-name" maxLength={90} value={content.name} onChange={(e) => set({ name: e.target.value })} /></Field>
              <Field id="mpe-intro" label="Introduction" hint={`${content.intro.length} / 400`}><textarea id="mpe-intro" rows={4} maxLength={400} value={content.intro} onChange={(e) => set({ intro: e.target.value })} /></Field>
              <div className="form-field"><span>Photo</span>{picker('Photo', content.photo, '', (photo) => set({ photo }))}</div>
              <div className="form-field"><span>Bannière</span>{picker('Bannière', content.cover, '', (cover) => set({ cover }))}{model.layout === 'riviera' || model.layout === 'mosaique' ? <small className="muted">Ce modèle remplace la bannière par ses propres motifs.</small> : null}</div>
            </div>
          </Card>

          <Card title="Coordonnées et réseaux" sub="Un champ vide masque son icône et son bouton.">
            <div className="form-grid">
              <Field id="mpe-phone" label="Téléphone"><input id="mpe-phone" type="tel" maxLength={40} value={content.phone} onChange={(e) => set({ phone: e.target.value })} /></Field>
              <Field id="mpe-whatsapp" label="WhatsApp" hint={content.whatsapp && !whatsappLink(content.whatsapp) ? 'Ajoutez l’indicatif du pays, sinon le bouton reste masqué.' : 'Avec l’indicatif du pays, par exemple +224…'}><input id="mpe-whatsapp" type="tel" maxLength={40} value={content.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} /></Field>
              <Field id="mpe-email" label="E-mail (carte de contact)"><input id="mpe-email" type="email" maxLength={160} value={content.email} onChange={(e) => set({ email: e.target.value })} /></Field>
              {SOCIALS.map(({ key, label }) => (
                <Field key={key} id={`mpe-${key}`} label={label}><input id={`mpe-${key}`} maxLength={200} placeholder="Lien ou @identifiant" value={content.socials[key]} onChange={(e) => set({ socials: { ...content.socials, [key]: e.target.value } })} /></Field>
              ))}
            </div>
          </Card>

          <Card title="Biens à la une" sub={`Jusqu’à ${FEATURED_MAX} biens, dans l’ordre de sélection. Sans choix, les ${FEATURED_DEFAULT} plus récents s’affichent.`}>
            {listings.length ? listings.map((item) => {
              const rank = visibleFeatured.indexOf(item.id);
              return (
                <label className="list-row mpe-check" key={item.id}>
                  <input type="checkbox" checked={rank >= 0} disabled={rank < 0 && visibleFeatured.length >= FEATURED_MAX} onChange={() => pick(item.id)} />
                  <span className="grow">{item.title}<span className="tiny muted"> {item.place}</span></span>
                  {rank >= 0 ? <Badge>{rank + 1}</Badge> : null}
                </label>
              );
            }) : <p className="muted">Publiez un bien depuis « Propriétés » pour le voir ici.</p>}
          </Card>

          <Card title="Secteurs" sub="Créés à partir de la ville et du quartier de vos biens publiés.">
            {order.length ? order.map((area, index) => (
              <div className="list-row mpe-area" key={area.key}>
                {picker(`Image du secteur ${area.name}`, area.setting?.image ?? '', area.fallback, (image) => touchArea(area.key, { image }))}
                <span className="grow"><strong>{area.name}</strong> <span className="tiny muted">{area.count} bien{area.count > 1 ? 's' : ''}</span></span>
                <label className="inline small"><input type="checkbox" checked={!area.setting?.hidden} onChange={(e) => touchArea(area.key, { hidden: !e.target.checked })} /> Visible</label>
                <button type="button" className="icon-btn" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Monter ${area.name}`}><span className="flip"><Ico name="down" sm /></span></button>
                <button type="button" className="icon-btn" disabled={index === order.length - 1} onClick={() => move(index, 1)} aria-label={`Descendre ${area.name}`}><Ico name="down" sm /></button>
              </div>
            )) : <p className="muted">Aucun secteur pour le moment. La section reste masquée sur votre page.</p>}
          </Card>

          <HandoversCard albums={content.handovers} urls={urls} busy={busy} send={sendPhotos}
            change={(next) => { set({}); setContent((value) => ({ ...value, handovers: next(value.handovers) })); }} />

          <Card title="Chiffre clé">
            <div className="form-grid">
              <Field id="mpe-value" label="Chiffre"><input id="mpe-value" maxLength={12} placeholder="120+" value={content.figure.value} onChange={(e) => set({ figure: { ...content.figure, value: e.target.value } })} /></Field>
              <Field id="mpe-label" label="Légende"><input id="mpe-label" maxLength={80} placeholder="familles accompagnées" value={content.figure.label} onChange={(e) => set({ figure: { ...content.figure, label: e.target.value } })} /></Field>
            </div>
          </Card>

          <Card title="Témoignages" sub="Publiez uniquement de vrais avis, avec l’accord de vos clients."
            action={content.testimonials.length < TESTIMONIALS_MAX ? <button type="button" className="btn small-btn" onClick={() => set({ testimonials: [...content.testimonials, { text: '', author: '', role: '', rating: 0 }] })}><Ico name="plus" sm /> Ajouter</button> : null}>
            {content.testimonials.length ? content.testimonials.map((item, index) => (
              <div className="mpe-quote" key={index}>
                <Field id={`mpe-q${index}`} label={`Avis ${index + 1}`}><textarea id={`mpe-q${index}`} rows={3} maxLength={500} value={item.text} onChange={(e) => quote(index, { text: e.target.value })} /></Field>
                <div className="form-grid">
                  <Field id={`mpe-a${index}`} label="Nom"><input id={`mpe-a${index}`} maxLength={80} value={item.author} onChange={(e) => quote(index, { author: e.target.value })} /></Field>
                  <Field id={`mpe-r${index}`} label="Précision (facultatif)"><input id={`mpe-r${index}`} maxLength={80} placeholder="Acheteuse à Kipé" value={item.role} onChange={(e) => quote(index, { role: e.target.value })} /></Field>
                  <Field id={`mpe-n${index}`} label="Note"><select id={`mpe-n${index}`} value={item.rating} onChange={(e) => quote(index, { rating: Number(e.target.value) })}><option value={0}>Sans note</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} / 5</option>)}</select></Field>
                </div>
                <button type="button" className="btn small-btn" onClick={() => set({ testimonials: content.testimonials.filter((_, i) => i !== index) })}><Ico name="trash" sm /> Supprimer</button>
              </div>
            )) : <p className="muted">Aucun témoignage. La section reste masquée sur votre page.</p>}
          </Card>

          <PaletteCard theme={content.theme} layout={model.layout as MicropageLayout} fonts={fonts} busy={busy} changed={themeChanged} online={online} message={themeMessage} onChange={setTheme} onSave={saveTheme} onCancel={() => setTheme(savedTheme)} />
        </fieldset>

        <aside className="card pad mpe-preview" id="mpe-preview">
          <div className="card-head">
            <div><h2>Aperçu</h2><p className="tiny muted">{dirty ? 'Enregistrez le brouillon pour actualiser l’aperçu.' : themeChanged ? 'Couleurs et police en cours d’essai, pas encore enregistrées.' : 'Dernier brouillon enregistré.'}</p></div>
            <a className="btn small-btn" href={preview} target="_blank" rel="noreferrer"><Ico name="external" sm /> Ouvrir</a>
          </div>
          <div className="mpe-types" role="group" aria-label="Taille de l’aperçu">
            <button type="button" aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')}>Mobile</button>
            <button type="button" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')}>Ordinateur</button>
          </div>
          <div className="mpe-frame" data-device={device}><iframe ref={frame} onLoad={paint} key={`${model.layout}-${refreshed}`} src={preview} title="Aperçu de la micropage" /></div>
        </aside>
      </div>
    </div>
  );
}
