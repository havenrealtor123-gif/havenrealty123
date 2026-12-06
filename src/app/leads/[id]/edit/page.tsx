import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../../lib/supabase/server';
import { AppShell } from '../../../../components/app-shell';
import { getShellData } from '../../../../lib/ui/shell-data';
import { PageHead, Card } from '../../../../lib/ui/primitives';
import { Ico } from '../../../../lib/ui/icons';
import { LeadEditForm, type LeadValues } from './edit-form';
import { getAssignees } from '../../../../lib/assignees';
import { getAgentLocale } from '../../../../lib/ui/locale';

export const metadata: Metadata = { title: 'Modifier le lead — Haven' };

export default async function EditLeadPage({ params }: PageProps<'/leads/[id]/edit'>) {
  const { id } = await params;
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  const supabase = await createClient();

  const { data } = await supabase
    .from('leads')
    .select('id, name, email, phone, stage, temperature, source, notes, budget, score, assigned_to')
    .eq('id', id)
    .maybeSingle();
  if (!data) notFound();
  const lead = data as LeadValues;
  const assignees = await getAssignees();
  const { currency } = await getAgentLocale();

  return (
    <AppShell active="leads" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Modifier le lead"
        desc={lead.name}
        actions={
          <Link className="btn" href={`/leads/${lead.id}`}>
            <Ico name="left" />
            Retour
          </Link>
        }
      />
      <div className="grid two">
        <div className="stack">
          <Card title="Informations du prospect">
            <LeadEditForm lead={lead} assignees={assignees} currency={currency} />
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
