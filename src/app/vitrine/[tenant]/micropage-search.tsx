'use client';

import { useId, useState } from 'react';
import { translator, type Lang } from '../../../core/i18n';
import { advancedCount, FEATURES, filterCount, SEARCH_TYPES, SORTS, writeZone, type Criteria } from '../../../core/listing-search';

const FORM = 'mp-search';
const amount = (value: FormDataEntryValue | null) => Number(String(value ?? '').trim());

/** The property search. A plain GET form: every search has its own address, and it works without JavaScript. */
export function MicropageSearch({ lang, action, keep, criteria, places, currency, compact = false }: {
  lang: Lang; action: string; keep: [string, string][]; criteria: Criteria; places: string[]; currency: string;
  /** On the results page: one row of fields, folded on phones. */
  compact?: boolean;
}) {
  const tr = translator(lang);
  const id = useId();
  const [error, setError] = useState('');
  const [shown, setShown] = useState(false);
  const used = filterCount({ ...criteria, zone: [] }); // the drawn zone is on the map, not in this form
  const unit = lang === 'en' ? 'SQ FT' : 'm²';

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    const form = event.currentTarget;
    const data = new FormData(form);
    const [min, max] = [amount(data.get('prix_min')), amount(data.get('prix_max'))];
    if (max && min > max) {
      event.preventDefault();
      setError(tr('Le prix minimum dépasse le prix maximum.'));
      setShown(true);
      (form.elements.namedItem('prix_min') as HTMLInputElement | null)?.focus();
      return;
    }
    // Leave the empty fields out of the address.
    event.preventDefault();
    const query = new URLSearchParams();
    for (const [key, value] of data) if (typeof value === 'string' && value.trim() && !(key === 'tri' && value === 'recents')) query.append(key, value.trim());
    window.location.assign(`${action}?${query}`);
  };
  const atLeast = (name: string, label: string, value: number) => (
    <label className="mp-f is-rooms">{label}
      <select name={name} defaultValue={value || ''}>
        <option value="">{tr('Indifférent')}</option>
        {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}+</option>)}
      </select>
    </label>
  );
  return (
    <form id={FORM} className={compact ? 'mp-search is-row' : 'mp-search'} role="search" aria-label={tr('Critères de recherche')} action={action} onSubmit={submit} data-shown={shown || undefined}>
      {keep.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {criteria.zone.length ? <input type="hidden" name="zone" value={writeZone(criteria.zone)} /> : null}
      {compact ? (
        <button type="button" className="mp-fold" aria-expanded={shown} onClick={() => setShown(!shown)}>
          <Sliders /><span>{used ? tr('Filtres ({n})', { n: used }) : tr('Filtres')}</span><Chevron />
        </button>
      ) : null}
      <div className="mp-fields">
        <fieldset className="mp-deal">
          <legend className="mp-sr">{tr('Projet')}</legend>
          {[...(compact ? [['', tr('Tous')]] : []), ['Vente', tr('Acheter')], ['Location', tr('Louer')]].map(([value, label]) => (
            <label key={value}><input type="radio" name="transaction" value={value} defaultChecked={criteria.transaction === value} /><span>{label}</span></label>
          ))}
        </fieldset>
        <label className="mp-f is-place">{tr('Lieu')}
          <input name="lieu" list={`${id}-places`} defaultValue={criteria.place} maxLength={100} autoComplete="off" placeholder={tr('Ville, code postal, quartier ou adresse')} />
        </label>
        <datalist id={`${id}-places`}>{places.map((place) => <option key={place} value={place} />)}</datalist>
        <label className="mp-f is-type">{tr('Type de bien')}
          <select name="type" defaultValue={criteria.type}>
            <option value="">{tr('Tous les types')}</option>
            {SEARCH_TYPES.map((type) => <option key={type} value={type}>{tr(type)}</option>)}
          </select>
        </label>
        <label className="mp-f">{tr('Prix min. ({currency})', { currency })}<input name="prix_min" type="number" min={0} step="any" inputMode="numeric" placeholder="0" defaultValue={criteria.min ?? ''} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} /></label>
        <label className="mp-f">{tr('Prix max. ({currency})', { currency })}<input name="prix_max" type="number" min={0} step="any" inputMode="numeric" defaultValue={criteria.max ?? ''} /></label>
        {atLeast('chambres', tr('Chambres'), criteria.beds)}
        {atLeast('bains', tr('Salles de bain'), criteria.baths)}
        <details className="mp-more" open={advancedCount(criteria) > 0}>
          <summary><Sliders />{tr('Filtres avancés')}{advancedCount(criteria) ? ` (${advancedCount(criteria)})` : ''}<Chevron /></summary>
          <div>
            <label className="mp-f">{tr('Surface minimum ({unit})', { unit })}<input name="surface" type="number" min={0} step="any" inputMode="numeric" placeholder={lang === 'en' ? '1500' : '100'} defaultValue={criteria.surface ?? ''} /></label>
            <fieldset className="mp-extras">
              <legend>{tr('Caractéristiques')}</legend>
              {FEATURES.map(({ code, label }) => <label key={code}><input type="checkbox" name="equip" value={code} defaultChecked={criteria.features.includes(code)} /><span>{tr(label)}</span></label>)}
            </fieldset>
          </div>
        </details>
        {error ? <p className="mp-status" role="alert" id={`${id}-error`}>{error}</p> : null}
        <button className="mp-btn is-main mp-go"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.500" /><path d="M16 16l5 5" /></svg><span>{compact ? tr('Rechercher') : tr('Rechercher les biens')}</span></button>
      </div>
    </form>
  );
}

const Sliders = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h9M18 6h3M3 12h3M12 12h9M3 18h11M20 18h1M15 3.500v5M9 9.500v5M17 15.500v5" /></svg>;
const Chevron = () => <svg className="mp-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>;

/** Belongs to the search form, but sits above the results. */
export function MicropageSort({ lang, value }: { lang: Lang; value: string }) {
  const tr = translator(lang);
  return (
    <label className="mp-sort"><span>{tr('Trier par')}</span>
      <select name="tri" form={FORM} defaultValue={value} onChange={(event) => event.currentTarget.form?.requestSubmit()}>
        {SORTS.map(({ key, label }) => <option key={key} value={key}>{tr(label)}</option>)}
      </select>
    </label>
  );
}
