'use client';

import { useActionState } from 'react';
import { saveProfile, type ProfileState } from './profile-actions';
import { Avatar } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';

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
  const [state, action, pending] = useActionState(saveProfile, initial);

  return (
    <form action={action} className="card pad" id="settings-form">
      <div className="card-head">
        <div>
          <h2>Profil agent</h2>
          <p className="muted small">Compte personnel</p>
        </div>
      </div>

      <div className="profile-top" style={{ marginBottom: 18 }}>
        <Avatar name={values.display_name || values.email} photo={values.photo_url} big />
        <div className="form-field grow">
          <label htmlFor="profile-photo">Photo de profil</label>
          <input id="profile-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" />
        </div>
      </div>

      <div className="form-grid">
        <div className="form-field">
          <label htmlFor="display_name">Nom complet</label>
          <input id="display_name" name="display_name" defaultValue={values.display_name} required />
        </div>
        <div className="form-field">
          <label htmlFor="profile-email">Email</label>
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

      {state.error && <p style={{ color: '#c0262d', margin: '8px 0 0' }}>{state.error}</p>}
      {state.message && <p style={{ color: '#1a7f37', margin: '8px 0 0' }}>{state.message}</p>}

      <div className="modal-actions">
        <button type="submit" className="btn primary" disabled={pending}>
          <Ico name="check" sm /> {pending ? 'Enregistrement…' : 'Enregistrer le profil'}
        </button>
      </div>
    </form>
  );
}
