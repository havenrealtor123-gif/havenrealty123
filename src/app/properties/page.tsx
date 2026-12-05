import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { Nav } from '../../components/nav';
import { deleteProperty, togglePublish } from './actions';
import { PropertyForm } from './property-form';

export const metadata: Metadata = { title: 'Propriétés — Haven' };

type Row = {
  id: string;
  address: string;
  city: string;
  status: string;
  transaction: string;
  price: number;
  surface: number | null;
  bedrooms: number | null;
  published: boolean;
};

export default async function PropertiesPage({ searchParams }: PageProps<'/properties'>) {
  const { error } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect('/auth/login');
  }

  // RLS restricts this to the current user's tenant automatically.
  const { data } = await supabase
    .from('properties')
    .select('id, address, city, status, transaction, price, surface, bedrooms, published')
    .order('city');
  const properties = (data ?? []) as Row[];

  const cell: React.CSSProperties = { padding: '6px 10px', borderBottom: '1px solid #eee', textAlign: 'left' };
  const btn: React.CSSProperties = { padding: '4px 8px', cursor: 'pointer' };

  return (
    <main style={{ maxWidth: 820, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <h1 style={{ marginTop: 0 }}>Propriétés</h1>

      {error === 'publish' && (
        <p style={{ color: '#c0262d' }}>
          Impossible de publier : le statut doit être « Actif » ou « Sous contrat ».
        </p>
      )}

      {properties.length === 0 ? (
        <p>Aucune propriété pour l’instant. Ajoute la première ci-dessous.</p>
      ) : (
        <table style={{ borderCollapse: 'collapse', width: '100%', marginBottom: 24 }}>
          <thead>
            <tr>
              <th style={cell}>Adresse</th>
              <th style={cell}>Ville</th>
              <th style={cell}>Transaction</th>
              <th style={cell}>Statut</th>
              <th style={cell}>Prix</th>
              <th style={cell}>Surface</th>
              <th style={cell}>Ch.</th>
              <th style={cell}>Publié</th>
              <th style={cell}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {properties.map((p) => (
              <tr key={p.id}>
                <td style={cell}>
                  <Link href={`/properties/${p.id}`}>{p.address}</Link>
                </td>
                <td style={cell}>{p.city}</td>
                <td style={cell}>{p.transaction}</td>
                <td style={cell}>{p.status}</td>
                <td style={cell}>{Number(p.price).toLocaleString('fr-FR')} €</td>
                <td style={cell}>{p.surface != null ? `${p.surface} m²` : '—'}</td>
                <td style={cell}>{p.bedrooms != null ? p.bedrooms : '—'}</td>
                <td style={cell}>{p.published ? 'Oui' : 'Non'}</td>
                <td style={cell}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Link href={`/properties/${p.id}/edit`} style={btn}>
                      Modifier
                    </Link>
                    <form action={togglePublish}>
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="publish" value={String(!p.published)} />
                      <button type="submit" style={btn}>
                        {p.published ? 'Dépublier' : 'Publier'}
                      </button>
                    </form>
                    <form action={deleteProperty}>
                      <input type="hidden" name="id" value={p.id} />
                      <button type="submit" style={{ ...btn, color: '#c0262d' }}>
                        Supprimer
                      </button>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2 style={{ fontSize: 18 }}>Ajouter une propriété</h2>
      <PropertyForm />
    </main>
  );
}
