'use client';

import { useActionState } from 'react';
import { savePreferences, type ProfileState } from './profile-actions';
import { Ico } from '../../lib/ui/icons';
import { FileDrop, SubmitButton } from '../../components/form-controls';

const initial: ProfileState = {};

export type BrandValues = {
  accent: string;
  theme: string;
  logo_url: string;
};

export function BrandForm({ values }: { values: BrandValues }) {
  const [state, action] = useActionState(savePreferences, initial);

  return (
    <form action={action} className="card pad" id="brand-form">
      <input type="hidden" name="preferencesKind" value="brand" />
      <div className="card-head">
        <div>
          <h2>Identité visuelle</h2>
          <p className="muted small">Le logo de l’agence et l’apparence du CRM.</p>
        </div>
      </div>

      <div className="profile-top">
        <div className="brand-mark">
          {values.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={values.logo_url} alt="Logo" />
          ) : (
            <Ico name="home" />
          )}
        </div>
        <FileDrop compact name="logo" accept="image/jpeg,image/png,image/webp" label="Choisir le logo de l’agence" hint="JPEG, PNG ou WebP, 2 Mo maximum" />
      </div>

      <div className="form-grid">
        <div className="form-field">
          <label htmlFor="accent">Couleur d’accent</label>
          <input
            id="accent"
            name="accent"
            type="color"
            className="color-field"
            defaultValue={values.accent}
          />
        </div>
        <div className="form-field">
          <label htmlFor="theme">Thème</label>
          <select id="theme" key={values.theme} name="theme" defaultValue={values.theme}>
            <option value="light">Clair</option>
            <option value="dark">Sombre</option>
          </select>
        </div>
      </div>

      {state.error ? <p className="form-msg error" role="alert">{state.error}</p> : null}
      {state.message ? <p className="form-msg ok" role="status">{state.message}</p> : null}

      <div className="modal-actions">
        <SubmitButton icon="check" pendingLabel="Application…">Appliquer</SubmitButton>
      </div>
    </form>
  );
}
