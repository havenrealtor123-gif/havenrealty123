import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { Nav } from '../../components/nav';
import { deleteAppointment, setAppointmentDone } from './actions';
import { AppointmentForm, type LeadOption } from './appointment-form';

export const metadata: Metadata = { title: 'Rendez-vous — Haven' };

type Row = { id: string; title: string; starts_at: string; lead_id: string | null; done: boolean };

export default async function AppointmentsPage({ searchParams }: PageProps<'/appointments'>) {
  const { lead: leadParam, q: qParam, when: whenParam, status: statusParam } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect('/auth/login');
  }

  const nowIso = new Date().toISOString();
  const q = (Array.isArray(qParam) ? qParam[0] : qParam ?? '').trim();
  const when = Array.isArray(whenParam) ? whenParam[0] : whenParam ?? '';
  const status = Array.isArray(statusParam) ? statusParam[0] : statusParam ?? '';
  const safeQ = q.replace(/[,()%*\\]/g, '').trim();
  const statusFilter = status === 'open' || status === 'done';
  const filtered = safeQ !== '' || when === 'upcoming' || when === 'past' || statusFilter;

  // RLS restricts both queries to the current user's tenant.
  let query = supabase.from('appointments').select('id, title, starts_at, lead_id, done').order('starts_at', { ascending: true });
  if (safeQ) query = query.ilike('title', `%${safeQ}%`);
  if (when === 'upcoming') query = query.gte('starts_at', nowIso);
  else if (when === 'past') query = query.lt('starts_at', nowIso);
  if (status === 'open') query = query.eq('done', false);
  else if (status === 'done') query = query.eq('done', true);
  const { data: apptData } = await query;
  const appointments = (apptData ?? []) as Row[];

  const { data: leadData } = await supabase.from('leads').select('id, name').order('name');
  const leads = (leadData ?? []) as LeadOption[];
  const leadName = new Map(leads.map((l) => [l.id, l.name]));

  const wanted = Array.isArray(leadParam) ? leadParam[0] : leadParam;
  const defaultLeadId = wanted && leadName.has(wanted) ? wanted : '';

  const now = Date.now();
  const cell: React.CSSProperties = { padding: '6px 10px', borderBottom: '1px solid #eee', textAlign: 'left' };
  const btn: React.CSSProperties = { padding: '4px 8px', cursor: 'pointer', color: '#c0262d' };
  const control: React.CSSProperties = { padding: 8 };

  return (
    <main style={{ maxWidth: 720, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <h1 style={{ marginTop: 0 }}>Rendez-vous</h1>

      <form method="get" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
        <input name="q" defaultValue={q} placeholder="Titre…" style={control} />
        <select name="when" defaultValue={when} style={control}>
          <option value="">Tous</option>
          <option value="upcoming">À venir</option>
          <option value="past">Passés</option>
        </select>
        <select name="status" defaultValue={statusFilter ? status : ''} style={control}>
          <option value="">Tous statuts</option>
          <option value="open">À effectuer</option>
          <option value="done">Effectués</option>
        </select>
        <button type="submit" style={{ padding: '8px 12px' }}>
          Filtrer
        </button>
        {filtered ? <Link href="/appointments">Réinitialiser</Link> : null}
      </form>

      {appointments.length === 0 ? (
        <p>{filtered ? 'Aucun rendez-vous ne correspond au filtre.' : 'Aucun rendez-vous pour l’instant. Ajoute le premier ci-dessous.'}</p>
      ) : (
        <table style={{ borderCollapse: 'collapse', width: '100%', marginBottom: 24 }}>
          <thead>
            <tr>
              <th style={cell}>Titre</th>
              <th style={cell}>Date et heure</th>
              <th style={cell}>Lead</th>
              <th style={cell}>Statut</th>
              <th style={cell}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {appointments.map((a) => {
              const past = new Date(a.starts_at).getTime() < now;
              return (
                <tr key={a.id}>
                  <td style={{ ...cell, textDecoration: a.done ? 'line-through' : undefined, color: a.done ? '#999' : undefined }}>
                    {a.title}
                  </td>
                  <td style={{ ...cell, color: past || a.done ? '#999' : undefined }}>
                    {new Date(a.starts_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                    {past ? ' (passé)' : ''}
                  </td>
                  <td style={cell}>{a.lead_id ? leadName.get(a.lead_id) ?? '—' : '—'}</td>
                  <td style={cell}>{a.done ? 'Effectué' : 'À effectuer'}</td>
                  <td style={cell}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <form action={setAppointmentDone}>
                        <input type="hidden" name="id" value={a.id} />
                        <input type="hidden" name="done" value={String(!a.done)} />
                        <button type="submit" style={{ padding: '4px 8px', cursor: 'pointer' }}>
                          {a.done ? 'Rouvrir' : 'Effectué'}
                        </button>
                      </form>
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
