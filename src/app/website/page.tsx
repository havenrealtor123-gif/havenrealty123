import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AppShell } from '../../components/app-shell';
import { ComingSoon } from '../../components/coming-soon';
import { getShellData } from '../../lib/ui/shell-data';

export const metadata: Metadata = { title: 'Mon site web — Haven' };

export default async function WebsitePage() {
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  return (
    <AppShell active="website" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <ComingSoon title="Mon site web" desc="Gérez votre vitrine publique et vos annonces en ligne." />
    </AppShell>
  );
}
