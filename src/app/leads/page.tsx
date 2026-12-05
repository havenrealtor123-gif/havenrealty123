import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { Nav } from '../../components/nav';
import { deleteLead } from './actions';
import { LeadForm } from './lead-form';

export const metadata: Metadata = { title: 'Leads — Haven' };

type Row = { id: string; name: string; email: string; phone: string; stage: string; source: string };

export default async function LeadsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect('/auth/login');
  }

  // RLS restricts this to the current user's tenant automatically.
  const { data } = await supabase
    .from('leads')
    .select('id, name, email, phone, stage, source')
    .order('name');
  const leads = (data ?? []) as Row[];

  const cell: React.CSSProperties = { padding: '6px 10px', borderBottom: '1px solid #eee', textAlign: 'left' };
  const btn: React.CSSProperties = { padding: '4px 8px', cursor: 'pointer', color: '#c0262d' };

  return (
    <main style={{ maxWidth: 720, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <h1 style={{ marginTop: 0 }}>Leads</h1>

      {leads.length === 0 ? (
        <p>Aucun lead pour l’instant. Ajoute le premier ci-dessous.</p>
      ) : (
        <table style={{ borderCollapse: 'collapse', width: '100%', marginBottom: 24 }}>
          <thead>
            <tr>
              <th style={cell}>Nom</th>
              <th style={cell}>Email</th>
              <th style={cell}>Téléphone</th>
              <th style={cell}>Étape</th>
              <th style={cell}>Source</th>
              <th style={cell}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((l) => (
              <tr key={l.id}>
                <td style={cell}>
                  <Link href={`/leads/${l.id}`}>{l.name}</Link>
                </td>
                <td style={cell}>{l.email}</td>
                <td style={cell}>{l.phone || '—'}</td>
                <td style={cell}>{l.stage}</td>
                <td style={cell}>{l.source || '—'}</td>
                <td style={cell}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Link href={`/leads/${l.id}/edit`} style={{ padding: '4px 8px' }}>
                      Modifier
                    </Link>
                    <form action={deleteLead}>
                      <input type="hidden" name="id" value={l.id} />
                      <button type="submit" style={btn}>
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

      <h2 style={{ fontSize: 18 }}>Ajouter un lead</h2>
      <LeadForm />
    </main>
  );
}
