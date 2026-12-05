'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { updateProperty, type PropertyState } from '../../actions';

const initial: PropertyState = {};
const statuses = ['Brouillon', 'Actif', 'Sous contrat', 'Vendu', 'Loué', 'Archivé'];

const field: React.CSSProperties = { display: 'grid', gap: 4 };
const input: React.CSSProperties = { padding: 8 };

export type PropertyValues = {
  id: string;
  address: string;
  city: string;
  transaction: string;
  status: string;
  price: number;
  surface: number | null;
  bedrooms: number | null;
  description: string;
};

export function PropertyEditForm({ property }: { property: PropertyValues }) {
  const [state, action, pending] = useActionState(updateProperty, initial);

  return (
    <form action={action} style={{ display: 'grid', gap: 12, maxWidth: 420 }}>
      <input type="hidden" name="id" value={property.id} />
      <label style={field}>
        <span>Adresse</span>
        <input name="address" required defaultValue={property.address} style={input} />
      </label>
      <label style={field}>
        <span>Ville</span>
        <input name="city" required defaultValue={property.city} style={input} />
      </label>
      <label style={field}>
        <span>Transaction</span>
        <select name="transaction" defaultValue={property.transaction} style={input}>
          <option value="Vente">Vente</option>
          <option value="Location">Location</option>
        </select>
      </label>
      <label style={field}>
        <span>Statut</span>
        <select name="status" defaultValue={property.status} style={input}>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label style={field}>
        <span>Prix (€)</span>
        <input name="price" type="number" min={0} step="1000" required defaultValue={property.price} style={input} />
      </label>
      <label style={field}>
        <span>Surface (m²) — optionnel</span>
        <input name="surface" type="number" min={0} step="1" defaultValue={property.surface ?? ''} style={input} />
      </label>
      <label style={field}>
        <span>Chambres — optionnel</span>
        <input name="bedrooms" type="number" min={0} step="1" defaultValue={property.bedrooms ?? ''} style={input} />
      </label>
      <label style={field}>
        <span>Description — optionnel</span>
        <textarea name="description" rows={4} defaultValue={property.description} style={input} />
      </label>

      {state.error && <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p>}

      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <button type="submit" disabled={pending} style={{ padding: 10 }}>
          {pending ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <Link href="/properties">Annuler</Link>
      </div>
    </form>
  );
}
