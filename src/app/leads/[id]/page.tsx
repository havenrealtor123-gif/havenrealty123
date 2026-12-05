import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../lib/supabase/server';
import { Nav } from '../../../components/nav';

export const metadata: Metadata = { title: 'Fiche lead — Haven' };

type Lead = {
  id: string;
  name: string;
  email: string;
  phone: string;
  stage: string;
  source: string;
  notes: string;
};

export default async function LeadDetailPage({ params }: PageProps<'/leads/[id]'>) {
  const { id } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect('/auth/login');
  }

  const { data: leadData } = await supabase
    .from('leads')
    .select('id, name, email, phone, stage, source, notes')
    .eq('id', id)
    .maybeSingle();
  if (!leadData) {
    notFound();
  }
  const lead = leadData as Lead;

  // Related activity, all scoped to this lead (and the tenant, via RLS).
  const [tasksRes, apptRes, inqRes] = await Promise.all([
    supabase.from('tasks').select('id, title, due').eq('lead_id', id).order('due', { ascending: true, nullsFirst: false }),
    supabase.from('appointments').select('id, title, starts_at').eq('lead_id', id).order('starts_at', { ascending: true }),
    supabase.from('inquiries').select('id, kind, message, created_at').eq('lead_id', id).order('created_at', { ascending: false }),
  ]);
  const tasks = (tasksRes.data ?? []) as { id: string; title: string; due: string | null }[];
  const appointments = (apptRes.data ?? []) as { id: string; title: string; starts_at: string }[];
  const inquiries = (inqRes.data ?? []) as { id: string; kind: string; message: string; created_at: string }[];

  const section: React.CSSProperties = { marginTop: 28 };
  const li: React.CSSProperties = { padding: '6px 0', borderBottom: '1px solid #eee' };

  return (
    <main style={{ maxWidth: 720, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <p style={{ margin: 0 }}>
        <Link href="/leads">← Tous les leads</Link>
      </p>
      <h1 style={{ marginBottom: 4 }}>{lead.name}</h1>
      <p style={{ marginTop: 0, color: '#555' }}>
        Étape <strong>{lead.stage}</strong>
        {lead.source ? ` · source ${lead.source}` : ''}
      </p>

      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        <li style={li}>
          Email : <a href={`mailto:${lead.email}`}>{lead.email}</a>
        </li>
        <li style={li}>Téléphone : {lead.phone || '—'}</li>
        {lead.notes ? (
          <li style={{ ...li, whiteSpace: 'pre-wrap' }}>Notes : {lead.notes}</li>
        ) : null}
      </ul>

      <div style={{ marginTop: 16, display: 'flex', flexWrap: 'wrap', gap: 16 }}>
        <Link href={`/leads/${lead.id}/edit`}>Modifier ce lead</Link>
        <Link href={`/tasks?lead=${lead.id}`}>+ Tâche</Link>
        <Link href={`/appointments?lead=${lead.id}`}>+ Rendez-vous</Link>
        <Link href={`/inquiries?lead=${lead.id}`}>+ Demande</Link>
      </div>

      <section style={section}>
        <h2 style={{ fontSize: 18 }}>Tâches ({tasks.length})</h2>
        {tasks.length === 0 ? (
          <p style={{ color: '#888' }}>Aucune tâche liée.</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {tasks.map((t) => (
              <li key={t.id} style={li}>
                <Link href={`/tasks/${t.id}/edit`}>{t.title}</Link>
                {t.due ? ` — échéance ${new Date(t.due).toLocaleDateString('fr-FR')}` : ''}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section style={section}>
        <h2 style={{ fontSize: 18 }}>Rendez-vous ({appointments.length})</h2>
        {appointments.length === 0 ? (
          <p style={{ color: '#888' }}>Aucun rendez-vous lié.</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {appointments.map((a) => (
              <li key={a.id} style={li}>
                <Link href={`/appointments/${a.id}/edit`}>{a.title}</Link>
                {' — '}
                {new Date(a.starts_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section style={section}>
        <h2 style={{ fontSize: 18 }}>Demandes ({inquiries.length})</h2>
        {inquiries.length === 0 ? (
          <p style={{ color: '#888' }}>Aucune demande liée.</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {inquiries.map((i) => (
              <li key={i.id} style={{ ...li, whiteSpace: 'pre-wrap' }}>
                <Link href={`/inquiries/${i.id}/edit`}>
                  <strong>{i.kind}</strong>
                </Link>
                {` · ${new Date(i.created_at).toLocaleDateString('fr-FR')}`}
                <br />
                {i.message.length > 160 ? `${i.message.slice(0, 160)}…` : i.message}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
