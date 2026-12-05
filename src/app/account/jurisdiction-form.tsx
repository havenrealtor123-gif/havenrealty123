'use client';

import { useActionState } from 'react';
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

const field: React.CSSProperties = { display: 'grid', gap: 4 };
const input: React.CSSProperties = { padding: 8 };

export function JurisdictionForm({ values }: { values: JurisdictionValues }) {
  const [state, action, pending] = useActionState(saveJurisdiction, initial);

  const text = (name: keyof JurisdictionValues, label: string, placeholder = '') => (
    <label style={field}>
      <span style={{ fontSize: 13, color: '#555' }}>{label}</span>
      <input name={name} defaultValue={values[name]} placeholder={placeholder} style={input} />
    </label>
  );

  return (
    <form action={action} style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        {text('country', 'Pays', 'France')}
        {text('region', 'État / région / province', 'Île-de-France')}
        {text('city', 'Ville', 'Paris')}
        {text('county', 'Comté / département', 'Paris (75)')}
        {text('activity_zone', 'Zone d’activité', 'Grand Paris')}
        {text('currency', 'Devise', 'EUR')}
        {text('language', 'Langue', 'fr')}
        {text('tax_system', 'Système fiscal applicable')}
      </div>
      <label style={field}>
        <span style={{ fontSize: 13, color: '#555' }}>Règles immobilières locales (notes)</span>
        <textarea name="local_rules" defaultValue={values.local_rules} rows={2} style={input} />
      </label>
      <label style={field}>
        <span style={{ fontSize: 13, color: '#555' }}>Licences et obligations professionnelles</span>
        <textarea name="licenses" defaultValue={values.licenses} rows={2} style={input} />
      </label>

      {state.error ? <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p> : null}
      {state.message ? <p style={{ color: '#1a7f37', margin: 0 }}>{state.message}</p> : null}

      <div>
        <button type="submit" disabled={pending} style={{ padding: 10, cursor: 'pointer' }}>
          {pending ? 'Enregistrement…' : 'Enregistrer la localisation'}
        </button>
      </div>
      <p style={{ fontSize: 12, color: '#888', margin: 0 }}>
        L’assistant IA utilise cette localisation pour adapter ses réponses juridiques, fiscales et de marché à votre
        juridiction. Il ne garantit jamais une information légale ou fiscale sans vérification auprès d’un professionnel
        local.
      </p>
    </form>
  );
}
