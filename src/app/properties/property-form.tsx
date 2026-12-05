'use client';

import { useActionState } from 'react';
import { addProperty, type PropertyState } from './actions';

const initial: PropertyState = {};
const statuses = ['Brouillon', 'Actif', 'Sous contrat', 'Vendu', 'Loué', 'Archivé'];

const field: React.CSSProperties = { display: 'grid', gap: 4 };
const input: React.CSSProperties = { padding: 8 };

export function PropertyForm() {
  const [state, action, pending] = useActionState(addProperty, initial);

  return (
    <form action={action} style={{ display: 'grid', gap: 12, maxWidth: 420 }}>
      <label style={field}>
        <span>Adresse</span>
        <input name="address" required style={input} />
      </label>
      <label style={field}>
        <span>Ville</span>
        <input name="city" required style={input} />
      </label>
      <label style={field}>
        <span>Transaction</span>
        <select name="transaction" defaultValue="Vente" style={input}>
          <option value="Vente">Vente</option>
          <option value="Location">Location</option>
        </select>
      </label>
      <label style={field}>
        <span>Statut</span>
        <select name="status" defaultValue="Brouillon" style={input}>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label style={field}>
        <span>Prix (€)</span>
        <input name="price" type="number" min={0} step="1000" required style={input} />
      </label>
      <label style={field}>
        <span>Surface (m²) — optionnel</span>
        <input name="surface" type="number" min={0} step="1" style={input} />
      </label>
      <label style={field}>
        <span>Chambres — optionnel</span>
        <input name="bedrooms" type="number" min={0} step="1" style={input} />
      </label>
      <label style={field}>
        <span>Description — optionnel</span>
        <textarea name="description" rows={4} style={input} />
      </label>

      {state.error && <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p>}
      {state.message && <p style={{ color: '#1a7f37', margin: 0 }}>{state.message}</p>}

      <button type="submit" disabled={pending} style={{ padding: 10 }}>
        {pending ? 'Ajout…' : 'Ajouter la propriété'}
      </button>
    </form>
  );
}
