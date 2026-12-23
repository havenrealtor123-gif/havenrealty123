'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { LocationMap } from '../../../components/location-map';
import { translator, type Lang } from '../../../core/i18n';
import { REASONS, SELLER_REASONS } from '../../../core/micropage';
import { submitRequest } from './micropage-actions';

export function MicropageGallery({ photos, title, lang }: { photos: string[]; title: string; lang: Lang }) {
  const tr = translator(lang);
  const [current, setCurrent] = useState(0);
  return (
    <div className="mp-shots">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div><img src={photos[current]} alt={photos.length > 1 ? tr('{title}, photo {i} sur {n}', { title, i: current + 1, n: photos.length }) : title} /></div>
      {photos.length > 1 ? photos.map((photo, index) => (
        <button type="button" key={photo} aria-label={tr('Afficher la photo {i}', { i: index + 1 })} aria-pressed={index === current} onClick={() => setCurrent(index)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" loading="lazy" />
        </button>
      )) : null}
    </div>
  );
}

export function MicropageMap(props: { latitude: number; longitude: number; exact: boolean; label: string; lang: Lang }) {
  const [failed, setFailed] = useState(false);
  return failed ? null : <div className="mp-map" role="group" aria-label={translator(props.lang)('Carte : {name}', { name: props.label })}><LocationMap latitude={props.latitude} longitude={props.longitude} exact={props.exact} onFail={() => setFailed(true)} /></div>;
}

type Form = 'visite' | 'contact';
type Opened = { form: Form; property: string };

/** Both popups. Any element with data-mp-open opens one; its link still works without JavaScript. */
export function MicropageRequests({ lang, tenant, preview, visits, sellers, listings, initial }: {
  lang: Lang;
  tenant: string; preview: boolean; visits: boolean; sellers: boolean;
  listings: { id: string; label: string }[]; initial: Opened | null;
}) {
  const tr = translator(lang);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const openedAt = useRef(0);

  useEffect(() => {
    const open = (value: Opened) => { setStatus(null); openedAt.current = Date.now(); setOpened(value); };
    if (initial) open(initial);
    const click = (event: MouseEvent) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = (event.target as Element | null)?.closest<HTMLElement>('[data-mp-open]');
      if (!target) return;
      event.preventDefault();
      open({ form: target.dataset.mpOpen === 'visite' && visits ? 'visite' : 'contact', property: target.dataset.mpProperty ?? '' });
    };
    document.addEventListener('click', click);
    return () => document.removeEventListener('click', click);
    // Only the address decides the initial popup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visits]);

  useEffect(() => { if (opened && !dialog.current?.open) dialog.current?.showModal(); }, [opened]);

  if (!opened) return null;
  const visit = opened.form === 'visite';
  const today = new Date();
  const min = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const send = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set('elapsed', String(Date.now() - openedAt.current));
    if (preview) { setStatus({ ok: true, text: tr('Ceci est un aperçu : aucune demande n’a été envoyée.') }); return; }
    start(async () => {
      try { setStatus(await submitRequest(data)); }
      catch { setStatus({ ok: false, text: tr('Envoi impossible. Vérifiez votre connexion et réessayez.') }); }
    });
  };
  return (
    <dialog ref={dialog} aria-labelledby="mp-title" onClose={() => setOpened(null)}>
      <form onSubmit={send}>
        <header>
          <h2 id="mp-title">{status?.ok ? tr('Merci !') : visit ? tr('Programmer une visite') : tr('Me contacter')}</h2>
          <button type="button" aria-label={tr('Fermer')} onClick={() => dialog.current?.close()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        </header>
        {status?.ok ? (
          <>
            <p role="status">{status.text}</p>
            <button type="button" className="send" onClick={() => dialog.current?.close()}>{tr('Fermer')}</button>
          </>
        ) : (
          <>
            <input type="hidden" name="tenant" value={tenant} />
            <input type="hidden" name="form" value={opened.form} />
            <div className="mp-trap" aria-hidden="true"><label>{tr('Site web')}<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
            {visit ? (
              <>
                <label>{tr('Bien concerné')}
                  <select name="property" defaultValue={opened.property} required={listings.length > 0}>
                    <option value="">{listings.length ? tr('Choisissez un bien') : tr('Aucun bien publié')}</option>
                    {listings.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                  </select>
                </label>
                <label className="half">{tr('Date souhaitée')}<input type="date" name="date" required min={min} /></label>
                <label className="half">{tr('Heure souhaitée')}<input type="time" name="time" required /></label>
              </>
            ) : (
              <>
                <input type="hidden" name="property" value={opened.property} />
                <label>{tr('Votre projet')}
                  <select name="reason" required defaultValue="">
                    <option value="" disabled>{tr('Choisissez un motif')}</option>
                    {REASONS.filter((reason) => sellers || !SELLER_REASONS.includes(reason)).map((reason) => <option key={reason} value={reason}>{tr(reason)}</option>)}
                  </select>
                </label>
              </>
            )}
            <label>{tr('Nom')}<input name="name" required maxLength={120} autoComplete="name" /></label>
            <label className="half">{tr('E-mail')}<input type="email" name="email" required maxLength={160} autoComplete="email" /></label>
            <label className="half">{tr('Téléphone')}<input type="tel" name="phone" required maxLength={40} autoComplete="tel" /></label>
            <label>{tr('Message')}<textarea name="message" rows={3} required maxLength={1500} /></label>
            <label className="check"><input type="checkbox" name="consent" required /><span>{tr('J’accepte que mes coordonnées soient utilisées par l’agent pour traiter ma demande.')}</span></label>
            {status ? <p className="mp-status" role="alert">{status.text}</p> : null}
            <button className="send" disabled={pending}>{pending ? tr('Envoi…') : tr('Envoyer ma demande')}</button>
          </>
        )}
      </form>
    </dialog>
  );
}
