'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { Ico } from '../../../../lib/ui/icons';
import { updateProperty, type PropertyState } from '../../actions';
import { TYPES } from '../../constants';

const initial: PropertyState = {};
const statuses = ['Brouillon', 'Actif', 'Sous contrat', 'Vendu', 'Loué', 'Archivé'];

export type PropertyValues = {
  id: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  type: string;
  transaction: string;
  status: string;
  price: number;
  surface: number | null;
  bedrooms: number | null;
  baths: number | null;
  description: string;
};

export function PropertyEditForm({ property }: { property: PropertyValues }) {
  const [state, action, pending] = useActionState(updateProperty, initial);

  return (
    <form action={action} className="stack">
      <input type="hidden" name="id" value={property.id} />
      <div className="form-grid">
        <div className="form-field">
          <label htmlFor="pe-address">Adresse *</label>
          <input id="pe-address" name="address" required defaultValue={property.address} />
        </div>
        <div className="form-field">
          <label htmlFor="pe-city">Ville *</label>
          <input id="pe-city" name="city" required defaultValue={property.city} />
        </div>
        <div className="form-field">
          <label htmlFor="pe-state">État / région</label>
          <input id="pe-state" name="state" defaultValue={property.state} placeholder="Nouvelle-Aquitaine…" />
        </div>
        <div className="form-field">
          <label htmlFor="pe-zip">Code postal</label>
          <input id="pe-zip" name="zip" defaultValue={property.zip} />
        </div>
        <div className="form-field">
          <label htmlFor="pe-type">Type</label>
          <select id="pe-type" name="type" defaultValue={property.type}>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="pe-transaction">Transaction</label>
          <select id="pe-transaction" name="transaction" defaultValue={property.transaction}>
            <option value="Vente">Vente</option>
            <option value="Location">Location</option>
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="pe-status">Statut</label>
          <select id="pe-status" name="status" defaultValue={property.status}>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="pe-price">Prix (€) *</label>
          <input id="pe-price" name="price" type="number" min={0} step="1000" required defaultValue={property.price} />
        </div>
        <div className="form-field">
          <label htmlFor="pe-surface">Surface (m²)</label>
          <input id="pe-surface" name="surface" type="number" min={0} step="1" defaultValue={property.surface ?? ''} />
        </div>
        <div className="form-field">
          <label htmlFor="pe-bedrooms">Chambres</label>
          <input id="pe-bedrooms" name="bedrooms" type="number" min={0} step="1" defaultValue={property.bedrooms ?? ''} />
        </div>
        <div className="form-field">
          <label htmlFor="pe-baths">Salles de bain</label>
          <input id="pe-baths" name="baths" type="number" min={0} step="0.5" defaultValue={property.baths ?? ''} />
        </div>
        <div className="form-field full">
          <label htmlFor="pe-description">Description</label>
          <textarea id="pe-description" name="description" rows={4} defaultValue={property.description} />
        </div>
      </div>

      {state.error ? <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p> : null}

      <div className="inline">
        <button type="submit" className="btn primary" disabled={pending}>
          <Ico name="check" />
          {pending ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <Link className="btn" href={`/properties/${property.id}`}>
          Annuler
        </Link>
      </div>
    </form>
  );
}
