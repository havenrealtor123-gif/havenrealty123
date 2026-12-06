import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../../lib/supabase/server';
import { AppShell } from '../../../../components/app-shell';
import { getShellData } from '../../../../lib/ui/shell-data';
import { PageHead, Card } from '../../../../lib/ui/primitives';
import { Ico } from '../../../../lib/ui/icons';
import { TaskEditForm, type TaskValues } from './edit-form';
import type { LeadOption } from '../../task-form';
import { getAssignees } from '../../../../lib/assignees';

export const metadata: Metadata = { title: 'Modifier la tâche — Haven' };

export default async function EditTaskPage({ params }: PageProps<'/tasks/[id]/edit'>) {
  const { id } = await params;
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  const supabase = await createClient();

  const { data } = await supabase.from('tasks').select('id, title, due, priority, lead_id, assigned_to').eq('id', id).maybeSingle();
  if (!data) notFound();
  const task = data as TaskValues;

  const { data: leadData } = await supabase.from('leads').select('id, name').order('name');
  const leads = (leadData ?? []) as LeadOption[];
  const assignees = await getAssignees();

  return (
    <AppShell active="tasks" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Modifier la tâche"
        desc={task.title}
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
            <TaskEditForm task={task} leads={leads} assignees={assignees} />
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
