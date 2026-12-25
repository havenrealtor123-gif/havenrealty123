'use client';

import { useActionState } from 'react';
import { SubmitButton } from '../../components/form-controls';
import { saveJurisdiction, type JurisdictionState } from './jurisdiction-actions';

const initial: JurisdictionState = {};

export type JurisdictionValues = {
  country: string;
  region: string;
  city: string;
  county: string;
  activity_zone: string;
  currency: string;
  language: string;
  tax_system: string;
  local_rules: string;
  licenses: string;
};

export function JurisdictionForm({ values }: { values: JurisdictionValues }) {
  const [state, action] = useActionState(saveJurisdiction, initial);

  const text = (name: keyof JurisdictionValues, label: string, placeholder = '') => (
    <div className="form-field">
      <label htmlFor={`loc-${name}`}>{label}</label>
      <input id={`loc-${name}`} name={name} defaultValue={values[name]} placeholder={placeholder} />
    </div>
  );

  return (
    <form action={action}>
      <div className="form-grid">
        {text('country', 'Pays', 'France')}
        {text('region', 'État / région / province', 'Île-de-France')}
        {text('city', 'Ville', 'Paris')}
        {text('county', 'Comté / département', 'Paris (75)')}
        {text('activity_zone', 'Zone d’activité', 'Grand Paris')}
        {text('currency', 'Devise (code à 3 lettres)', 'EUR')}
        {text('language', 'Langue', 'fr')}
        {text('tax_system', 'Système fiscal applicable')}
        <div className="form-field full">
          <label htmlFor="loc-local_rules">Règles immobilières locales (notes)</label>
          <textarea id="loc-local_rules" name="local_rules" defaultValue={values.local_rules} rows={2} />
        </div>
        <div className="form-field full">
          <label htmlFor="loc-licenses">Licences et obligations professionnelles</label>
          <textarea id="loc-licenses" name="licenses" defaultValue={values.licenses} rows={2} />
        </div>
      </div>

      {state.error ? <p className="form-msg error" role="alert">{state.error}</p> : null}
      {state.message ? <p className="form-msg ok" role="status">{state.message}</p> : null}

      <div className="modal-actions">
        <SubmitButton icon="check" pendingLabel="Enregistrement…">Enregistrer la localisation</SubmitButton>
      </div>
      <p className="small muted form-note">
        L’assistant IA utilise cette localisation pour adapter ses réponses juridiques, fiscales et de marché à votre
        juridiction. Il ne garantit jamais une information légale ou fiscale sans vérification auprès d’un professionnel
        local.
      </p>
    </form>
  );
}
