'use client';

import { useActionState } from 'react';
import { updateProperty, type PropertyState } from '../../actions';
import { TYPES } from '../../constants';
import { FeatureFields } from '../../feature-fields';
import { LocationFields, type LocationValues } from '../../location-fields';

const initial: PropertyState = {};
const statuses = ['Brouillon', 'Actif', 'Sous contrat', 'Vendu', 'Loué', 'Archivé'];

/**
 * Edit form fields, reproducing the prototype's two-column `addProperty()` layout.
 * The form carries id="property-edit" so the submit button and the Visibilité
 * selector — which live in the right "Publication" card (see the edit page) —
 * drive this form via the HTML `form` attribute, without nesting the photo forms.
 */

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
  title: string;
  neighborhood: string;
  rooms: number | null;
  features: string[];
} & LocationValues;

export function PropertyEditForm({
  property,
  currency,
  unit,
}: {
  property: PropertyValues;
  currency: string;
  unit: string;
}) {
  const [state, action] = useActionState(updateProperty, initial);

  return (
    <form id="property-edit" action={action} className="stack">
      <input type="hidden" name="id" value={property.id} />
      <div className="form-grid">
        <div className="form-field full">
          <label htmlFor="pe-title">Titre de l’annonce (facultatif)</label>
          <input id="pe-title" name="title" maxLength={120} placeholder="Villa lumineuse avec jardin" defaultValue={property.title} />
        </div>
        <div className="form-field">
          <label htmlFor="pe-address">Adresse *</label>
          <input id="pe-address" name="address" required defaultValue={property.address} />
        </div>
        <div className="form-field">
          <label htmlFor="pe-city">Ville *</label>
          <input id="pe-city" name="city" required defaultValue={property.city} />
        </div>
        <div className="form-field">
          <label htmlFor="pe-neighborhood">Quartier</label>
          <input id="pe-neighborhood" name="neighborhood" maxLength={80} defaultValue={property.neighborhood} />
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
          <label htmlFor="pe-price">Prix ({currency}) *</label>
          <input id="pe-price" name="price" type="number" min={0} step="1" required defaultValue={property.price} />
        </div>
        <div className="form-field">
          <label htmlFor="pe-surface">Surface ({unit})</label>
          <input id="pe-surface" name="surface" type="number" min={0} step="1" defaultValue={property.surface ?? ''} />
        </div>
        <div className="form-field">
          <label htmlFor="pe-rooms">Pièces</label>
          <input id="pe-rooms" name="rooms" type="number" min={0} step="1" defaultValue={property.rooms ?? ''} />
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
        <FeatureFields value={property.features} />
      </div>

      <hr className="divider" />
      <h2>Localisation publique</h2>
      <LocationFields value={property} />

      {state.error ? <p className="form-msg error" role="alert">{state.error}</p> : null}
    </form>
  );
}
