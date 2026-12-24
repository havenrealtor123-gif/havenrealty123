'use client';

import { useActionState } from 'react';
import { saveProfile, type ProfileState } from './profile-actions';
import { Avatar } from '../../lib/ui/primitives';
import { FileDrop, SubmitButton } from '../../components/form-controls';

const initial: ProfileState = {};

export type ProfileValues = {
  display_name: string;
  email: string;
  phone: string;
  company_name: string;
  city: string;
  license: string;
  photo_url: string;
};

export function ProfileForm({ values }: { values: ProfileValues }) {
  const [state, action] = useActionState(saveProfile, initial);

  return (
    <form action={action} className="card pad" id="settings-form">
      <div className="card-head">
        <div>
          <h2>Profil agent</h2>
          <p className="muted small">Les informations affichées dans votre CRM.</p>
        </div>
      </div>

      <div className="profile-top">
        <Avatar name={values.display_name || values.email} photo={values.photo_url} big />
        <FileDrop compact name="photo" accept="image/jpeg,image/png,image/webp" label="Choisir une photo de profil" hint="JPEG, PNG ou WebP, 2 Mo maximum" />
      </div>

      <div className="form-grid">
        <div className="form-field">
          <label htmlFor="display_name">Nom complet</label>
          <input id="display_name" name="display_name" defaultValue={values.display_name} required />
        </div>
        <div className="form-field">
          <label htmlFor="profile-email">E-mail</label>
          <input id="profile-email" type="email" defaultValue={values.email} disabled />
        </div>
        <div className="form-field">
          <label htmlFor="phone">Téléphone</label>
          <input id="phone" name="phone" type="tel" defaultValue={values.phone} />
        </div>
        <div className="form-field">
          <label htmlFor="company_name">Agence</label>
          <input id="company_name" name="company_name" defaultValue={values.company_name} required />
        </div>
        <div className="form-field">
          <label htmlFor="profile-city">Ville</label>
          <input id="profile-city" name="city" defaultValue={values.city} />
        </div>
        <div className="form-field">
          <label htmlFor="license">Licence immobilière</label>
          <input id="license" name="license" defaultValue={values.license} />
        </div>
      </div>

      {state.error ? <p className="form-msg error" role="alert">{state.error}</p> : null}
      {state.message ? <p className="form-msg ok" role="status">{state.message}</p> : null}

      <div className="modal-actions">
        <SubmitButton icon="check" pendingLabel="Enregistrement…">Enregistrer le profil</SubmitButton>
      </div>
    </form>
  );
}
