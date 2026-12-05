import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../../lib/supabase/server';
import { AppShell } from '../../../components/app-shell';
import { getShellData } from '../../../lib/ui/shell-data';
import { PageHead, Card } from '../../../lib/ui/primitives';
import { Ico } from '../../../lib/ui/icons';
import { AppointmentForm, type LeadOption } from '../appointment-form';

export const metadata: Metadata = { title: 'Nouvel événement — Haven' };

export default async function NewAppointmentPage({ searchParams }: PageProps<'/appointments/new'>) {
  const sp = await searchParams;
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');

  const supabase = await createClient();
  const { data: leadData } = await supabase.from('leads').select('id, name').order('name');
  const leads = (leadData ?? []) as LeadOption[];
  const leadName = new Map(leads.map((l) => [l.id, l.name]));

  const wantedLead = Array.isArray(sp.lead) ? sp.lead[0] : sp.lead;
  const defaultLeadId = wantedLead && leadName.has(wantedLead) ? wantedLead : '';
  const wantedDate = Array.isArray(sp.date) ? sp.date[0] : sp.date ?? '';
  const defaultDate = /^\d{4}-\d{2}-\d{2}$/.test(wantedDate) ? wantedDate : '';

  return (
    <AppShell active="calendar" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Nouvel événement"
        desc="Planifiez une visite, un appel ou une réunion."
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
            <AppointmentForm leads={leads} defaultLeadId={defaultLeadId} defaultDate={defaultDate} />
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
