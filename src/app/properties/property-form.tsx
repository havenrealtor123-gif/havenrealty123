'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { Ico } from '../../lib/ui/icons';
import { Card } from '../../lib/ui/primitives';
import { addProperty, type PropertyState } from './actions';
import { STATUSES, TYPES } from './constants';
import { LocationFields } from './location-fields';

const initial: PropertyState = {};

/**
 * "Ajouter une propriété" form, reproducing the prototype's two-column
 * `addProperty()` layout: a left "Informations principales" card with all the
 * fields, and a right column with a "Photos" card and a "Publication" card that
 * carries the visibility selector and the submit / cancel buttons. The price
 * currency and surface unit follow the agent's jurisdiction (USD / ft² in the US,
 * EUR / m² in the euro zone, etc.), passed in from the server page.
 *
 * Photos are uploaded after creation (Storage needs the saved property id), so
 * the Photos card here is informational — the real uploader lives on the edit page.
 */
export function PropertyForm({ currency, unit }: { currency: string; unit: string }) {
  const [state, action, pending] = useActionState(addProperty, initial);

  return (
    <form action={action} className="grid two">
      <div className="stack">
        <Card title="Informations principales">
          <div className="form-grid">
            <div className="form-field full">
              <label htmlFor="pf-title">Titre de l’annonce (facultatif)</label>
              <input id="pf-title" name="title" maxLength={120} placeholder="Villa lumineuse avec jardin" />
            </div>
            <div className="form-field">
              <label htmlFor="pf-address">Adresse *</label>
              <input id="pf-address" name="address" required />
            </div>
            <div className="form-field">
              <label htmlFor="pf-city">Ville *</label>
              <input id="pf-city" name="city" required />
            </div>
            <div className="form-field">
              <label htmlFor="pf-neighborhood">Quartier</label>
              <input id="pf-neighborhood" name="neighborhood" maxLength={80} />
            </div>
            <div className="form-field">
              <label htmlFor="pf-state">État / région</label>
              <input id="pf-state" name="state" placeholder="Nouvelle-Aquitaine…" />
            </div>
            <div className="form-field">
              <label htmlFor="pf-zip">Code postal</label>
              <input id="pf-zip" name="zip" />
            </div>
            <div className="form-field">
              <label htmlFor="pf-transaction">Transaction</label>
              <select id="pf-transaction" name="transaction" defaultValue="Vente">
                <option value="Vente">Vente</option>
                <option value="Location">Location</option>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="pf-price">Prix ({currency}) * — par mois si location</label>
              <input id="pf-price" name="price" type="number" min={0} step="1000" required />
            </div>
            <div className="form-field">
              <label htmlFor="pf-type">Type de propriété</label>
              <select id="pf-type" name="type" defaultValue="Maison">
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="pf-surface">Surface ({unit})</label>
              <input id="pf-surface" name="surface" type="number" min={0} step="1" />
            </div>
            <div className="form-field">
              <label htmlFor="pf-rooms">Pièces</label>
              <input id="pf-rooms" name="rooms" type="number" min={0} step="1" />
            </div>
            <div className="form-field">
              <label htmlFor="pf-bedrooms">Chambres</label>
              <input id="pf-bedrooms" name="bedrooms" type="number" min={0} step="1" defaultValue={3} />
            </div>
            <div className="form-field">
              <label htmlFor="pf-baths">Salles de bain</label>
              <input id="pf-baths" name="baths" type="number" min={0} step="0.5" defaultValue={2} />
            </div>
            <div className="form-field">
              <label htmlFor="pf-status">Statut</label>
              <select id="pf-status" name="status" defaultValue="Brouillon">
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field full">
              <label htmlFor="pf-description">Description</label>
              <textarea id="pf-description" name="description" rows={4} />
            </div>
          </div>
        </Card>
        <Card title="Localisation publique">
          <LocationFields />
        </Card>
      </div>

      <div className="stack" style={{ alignContent: 'start' }}>
        <Card title="Photos de la propriété">
          <div className="upload">
            <Ico name="image" />
            <p className="small muted" style={{ margin: '8px 0' }}>
              Importez jusqu’à 5 images locales (JPEG, PNG ou WebP, max. 2 Mo chacune).
            </p>
          </div>
          <p className="small muted" style={{ marginTop: 10 }}>
            Sans photo, une illustration intégrée sera utilisée. Les photos s’ajoutent après la création du bien.
          </p>
        </Card>

        <Card title="Publication">
          <p className="muted small" style={{ marginBottom: 15 }}>
            Enregistrez le bien en privé ou publiez-le sur votre site public. La publication est distincte du statut commercial.
          </p>
          <div className="form-field">
            <label htmlFor="pf-visibility">Visibilité</label>
            <select id="pf-visibility" name="visibility" defaultValue="private">
              <option value="private">Non publié</option>
              <option value="public">Publié sur mon site</option>
            </select>
          </div>
          <p className="tiny muted" style={{ margin: '8px 0 14px' }}>
            Seuls les biens actifs ou sous contrat peuvent être publiés.
          </p>

          {state.error ? <p style={{ color: '#c0262d', margin: '0 0 10px' }}>{state.error}</p> : null}
          {state.message ? <p style={{ color: '#1a7f37', margin: '0 0 10px' }}>{state.message}</p> : null}

          <button type="submit" className="btn primary block" disabled={pending}>
            <Ico name="check" />
            {pending ? 'Création…' : 'Créer la propriété'}
          </button>
          <div style={{ marginTop: 8 }}>
            <Link className="btn block" href="/properties">
              Annuler
            </Link>
          </div>
        </Card>
      </div>
    </form>
  );
}
