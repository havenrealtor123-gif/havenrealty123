'use client';

import { useActionState } from 'react';
import { savePreferences, type ProfileState } from './profile-actions';
import { Ico } from '../../lib/ui/icons';

const initial: ProfileState = {};

export type BrandValues = {
  accent: string;
  theme: string;
  logo_url: string;
};

export function BrandForm({ values }: { values: BrandValues }) {
  const [state, action, pending] = useActionState(savePreferences, initial);

  return (
    <form action={action} className="card pad" id="brand-form">
      <input type="hidden" name="preferencesKind" value="brand" />
      <div className="card-head">
        <h2>Identité visuelle</h2>
      </div>

      <div className="profile-top" style={{ marginBottom: 16 }}>
        <div className="brand-mark" style={{ width: 58, height: 58 }}>
          {values.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={values.logo_url} alt="Logo" />
          ) : (
            <Ico name="home" />
          )}
        </div>
        <div className="form-field grow">
          <label htmlFor="brand-logo">Logo de l&apos;agence</label>
          <input id="brand-logo" name="logo" type="file" accept="image/jpeg,image/png,image/webp" />
        </div>
      </div>

      <div className="form-grid">
        <div className="form-field">
          <label htmlFor="accent">Couleur d&apos;accent</label>
          <input
            id="accent"
            name="accent"
            type="color"
            defaultValue={values.accent}
            style={{ width: 75, height: 36, border: 0, background: 'transparent' }}
          />
        </div>
        <div className="form-field">
          <label htmlFor="theme">Thème</label>
          <select id="theme" name="theme" defaultValue={values.theme}>
            <option value="light">Clair</option>
            <option value="dark">Sombre</option>
          </select>
        </div>
      </div>

      {state.error && <p style={{ color: '#c0262d', margin: '8px 0 0' }}>{state.error}</p>}
      {state.message && <p style={{ color: '#1a7f37', margin: '8px 0 0' }}>{state.message}</p>}

      <div className="modal-actions">
        <button type="submit" className="btn primary" disabled={pending}>
          {pending ? 'Application…' : 'Appliquer'}
        </button>
      </div>
    </form>
  );
}
