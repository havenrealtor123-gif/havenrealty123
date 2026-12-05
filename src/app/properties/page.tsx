import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { PropertyForm } from './property-form';

export const metadata: Metadata = { title: 'Propriétés — Haven' };

type Row = {
  id: string;
  address: string;
  city: string;
  status: string;
  transaction: string;
  price: number;
  published: boolean;
};

export default async function PropertiesPage() {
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
    .select('id, address, city, status, transaction, price, published')
    .order('city');
  const properties = (data ?? []) as Row[];

  const cell: React.CSSProperties = { padding: '6px 10px', borderBottom: '1px solid #eee', textAlign: 'left' };

  return (
    <main style={{ maxWidth: 720, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <p style={{ margin: 0 }}>
        <Link href="/account">← Mon compte</Link>
      </p>
      <h1>Propriétés</h1>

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
            </tr>
          </thead>
          <tbody>
            {properties.map((p) => (
              <tr key={p.id}>
                <td style={cell}>{p.address}</td>
                <td style={cell}>{p.city}</td>
                <td style={cell}>{p.transaction}</td>
                <td style={cell}>{p.status}</td>
                <td style={cell}>{Number(p.price).toLocaleString('fr-FR')} €</td>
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
