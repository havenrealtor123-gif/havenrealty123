import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../../lib/supabase/server';
import { AppShell } from '../../../components/app-shell';
import { getShellData } from '../../../lib/ui/shell-data';
import { PageHead, Card } from '../../../lib/ui/primitives';
import { Ico } from '../../../lib/ui/icons';
import { TaskForm, type LeadOption } from '../task-form';
import { getAssignees } from '../../../lib/assignees';

export const metadata: Metadata = { title: 'Nouvelle tâche — Haven' };

export default async function NewTaskPage({ searchParams }: PageProps<'/tasks/new'>) {
  const sp = await searchParams;
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');

  const supabase = await createClient();
  const [{ data: leadData }, assignees] = await Promise.all([
    supabase.from('leads').select('id, name').order('name'),
    getAssignees(),
  ]);
  const leads = (leadData ?? []) as LeadOption[];
  const leadName = new Map(leads.map((l) => [l.id, l.name]));
  const wanted = Array.isArray(sp.lead) ? sp.lead[0] : sp.lead;
  const defaultLeadId = wanted && leadName.has(wanted) ? wanted : '';

  return (
    <AppShell active="tasks" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Nouvelle tâche"
        desc="Ajoutez une relance ou une action à suivre."
        actions={
          <Link className="btn" href="/tasks">
            <Ico name="left" />
            Retour
          </Link>
        }
      />
      <div className="grid two">
        <div className="stack">
          <Card title="Détails de la tâche">
            <TaskForm leads={leads} assignees={assignees} defaultLeadId={defaultLeadId} />
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
