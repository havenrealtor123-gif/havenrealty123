import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { Nav } from '../../components/nav';
import { deleteAppointment } from './actions';
import { AppointmentForm, type LeadOption } from './appointment-form';

export const metadata: Metadata = { title: 'Rendez-vous — Haven' };

type Row = { id: string; title: string; starts_at: string; lead_id: string | null };

export default async function AppointmentsPage({ searchParams }: PageProps<'/appointments'>) {
  const { lead: leadParam } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect('/auth/login');
  }

  // RLS restricts both queries to the current user's tenant.
  const { data: apptData } = await supabase
    .from('appointments')
    .select('id, title, starts_at, lead_id')
    .order('starts_at', { ascending: true });
  const appointments = (apptData ?? []) as Row[];

  const { data: leadData } = await supabase.from('leads').select('id, name').order('name');
  const leads = (leadData ?? []) as LeadOption[];
  const leadName = new Map(leads.map((l) => [l.id, l.name]));

  const wanted = Array.isArray(leadParam) ? leadParam[0] : leadParam;
  const defaultLeadId = wanted && leadName.has(wanted) ? wanted : '';

  const now = Date.now();
  const cell: React.CSSProperties = { padding: '6px 10px', borderBottom: '1px solid #eee', textAlign: 'left' };
  const btn: React.CSSProperties = { padding: '4px 8px', cursor: 'pointer', color: '#c0262d' };

  return (
    <main style={{ maxWidth: 720, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <h1 style={{ marginTop: 0 }}>Rendez-vous</h1>

      {appointments.length === 0 ? (
        <p>Aucun rendez-vous pour l’instant. Ajoute le premier ci-dessous.</p>
      ) : (
        <table style={{ borderCollapse: 'collapse', width: '100%', marginBottom: 24 }}>
          <thead>
            <tr>
              <th style={cell}>Titre</th>
              <th style={cell}>Date et heure</th>
              <th style={cell}>Lead</th>
              <th style={cell}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {appointments.map((a) => {
              const past = new Date(a.starts_at).getTime() < now;
              return (
                <tr key={a.id}>
                  <td style={cell}>{a.title}</td>
                  <td style={{ ...cell, color: past ? '#999' : undefined }}>
                    {new Date(a.starts_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                    {past ? ' (passé)' : ''}
                  </td>
                  <td style={cell}>{a.lead_id ? leadName.get(a.lead_id) ?? '—' : '—'}</td>
                  <td style={cell}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <Link href={`/appointments/${a.id}/edit`} style={{ padding: '4px 8px' }}>
                        Modifier
                      </Link>
                      <form action={deleteAppointment}>
                        <input type="hidden" name="id" value={a.id} />
                        <button type="submit" style={btn}>
                          Supprimer
                        </button>
                      </form>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <h2 style={{ fontSize: 18 }}>Ajouter un rendez-vous</h2>
      <AppointmentForm leads={leads} defaultLeadId={defaultLeadId} />
    </main>
  );
}
