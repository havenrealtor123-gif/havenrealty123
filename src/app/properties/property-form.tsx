'use client';

import { useActionState } from 'react';
import { Ico } from '../../lib/ui/icons';
import { addProperty, type PropertyState } from './actions';
import { TYPES } from './constants';

const initial: PropertyState = {};
const statuses = ['Brouillon', 'Actif', 'Sous contrat', 'Vendu', 'Loué', 'Archivé'];

export function PropertyForm() {
  const [state, action, pending] = useActionState(addProperty, initial);

  return (
    <form action={action} className="stack">
      <div className="form-grid">
        <div className="form-field">
          <label htmlFor="pf-address">Adresse *</label>
          <input id="pf-address" name="address" required />
        </div>
        <div className="form-field">
          <label htmlFor="pf-city">Ville *</label>
          <input id="pf-city" name="city" required />
        </div>
        <div className="form-field">
          <label htmlFor="pf-type">Type</label>
          <select id="pf-type" name="type" defaultValue="Maison">
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="pf-transaction">Transaction</label>
          <select id="pf-transaction" name="transaction" defaultValue="Vente">
            <option value="Vente">Vente</option>
            <option value="Location">Location</option>
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="pf-status">Statut</label>
          <select id="pf-status" name="status" defaultValue="Brouillon">
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="pf-price">Prix (€) *</label>
          <input id="pf-price" name="price" type="number" min={0} step="1000" required />
        </div>
        <div className="form-field">
          <label htmlFor="pf-surface">Surface (m²)</label>
          <input id="pf-surface" name="surface" type="number" min={0} step="1" />
        </div>
        <div className="form-field">
          <label htmlFor="pf-bedrooms">Chambres</label>
          <input id="pf-bedrooms" name="bedrooms" type="number" min={0} step="1" />
        </div>
        <div className="form-field full">
          <label htmlFor="pf-description">Description</label>
          <textarea id="pf-description" name="description" rows={4} />
        </div>
      </div>

      {state.error ? <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p> : null}
      {state.message ? <p style={{ color: '#1a7f37', margin: 0 }}>{state.message}</p> : null}

      <div>
        <button type="submit" className="btn primary" disabled={pending}>
          <Ico name="check" />
          {pending ? 'Ajout…' : 'Créer la propriété'}
        </button>
      </div>
    </form>
  );
}
