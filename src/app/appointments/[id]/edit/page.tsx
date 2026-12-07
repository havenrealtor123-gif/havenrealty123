import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../../lib/supabase/server';
import { AppShell } from '../../../../components/app-shell';
import { getShellData } from '../../../../lib/ui/shell-data';
import { PageHead, Card } from '../../../../lib/ui/primitives';
import { Ico } from '../../../../lib/ui/icons';
import { AppointmentEditForm, type AppointmentValues } from './edit-form';
import type { LeadOption } from '../../constants';
import { deleteAppointment, setAppointmentDone } from '../../actions';

export const metadata: Metadata = { title: 'Modifier le rendez-vous — Haven' };

export default async function EditAppointmentPage({ params }: PageProps<'/appointments/[id]/edit'>) {
  const { id } = await params;
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  const supabase = await createClient();

  const { data } = await supabase.from('appointments').select('id, title, starts_at, type, lead_id, done').eq('id', id).maybeSingle();
  if (!data) notFound();
  const appointment = data as AppointmentValues;

  const { data: leadData } = await supabase.from('leads').select('id, name').order('name');
  const leads = (leadData ?? []) as LeadOption[];

  return (
    <AppShell active="calendar" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Modifier le rendez-vous"
        desc={appointment.title}
        actions={
          <Link className="btn" href="/appointments">
            <Ico name="left" />
            Retour
          </Link>
        }
      />
      <div className="grid two">
        <div className="stack">
          <Card title="Détails du rendez-vous">
            <AppointmentEditForm appointment={appointment} leads={leads} />
          </Card>
          <Card title="Suivi du rendez-vous">
            <form action={setAppointmentDone} className="inline">
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="done" value={String(!data.done)} />
              <button type="submit" className="btn">{data.done ? 'Marquer à faire' : 'Marquer comme effectué'}</button>
            </form>
            <form action={deleteAppointment} style={{ marginTop: 12 }}>
              <input type="hidden" name="id" value={id} />
              <button type="submit" className="btn danger">Supprimer le rendez-vous</button>
            </form>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
