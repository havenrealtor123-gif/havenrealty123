import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AppShell } from '../../components/app-shell';
import { ComingSoon } from '../../components/coming-soon';
import { getShellData } from '../../lib/ui/shell-data';

export const metadata: Metadata = { title: 'Pipeline — Haven' };

export default async function PipelinePage() {
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  return (
    <AppShell active="pipeline" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <ComingSoon title="Pipeline commercial" desc="Visualisez vos opportunités et faites-les progresser vers la signature." />
    </AppShell>
  );
}
