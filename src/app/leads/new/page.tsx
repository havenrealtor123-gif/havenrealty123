import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '../../../components/app-shell';
import { getShellData } from '../../../lib/ui/shell-data';
import { PageHead, Card } from '../../../lib/ui/primitives';
import { Ico } from '../../../lib/ui/icons';
import { LeadForm } from '../lead-form';
import { getAssignees } from '../../../lib/assignees';

export const metadata: Metadata = { title: 'Nouveau lead — Haven' };

export default async function NewLeadPage() {
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  const assignees = await getAssignees();

  return (
    <AppShell active="leads" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Nouveau lead"
        desc="Ajoutez un prospect et renseignez ses informations."
        actions={
          <Link className="btn" href="/leads">
            <Ico name="left" />
            Retour
          </Link>
        }
      />
      <div className="grid two">
        <div className="stack">
          <Card title="Informations du prospect">
            <LeadForm assignees={assignees} />
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
