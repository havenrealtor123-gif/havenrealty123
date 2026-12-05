import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AppShell } from '../../components/app-shell';
import { ComingSoon } from '../../components/coming-soon';
import { getShellData } from '../../lib/ui/shell-data';

export const metadata: Metadata = { title: 'Analytics — Haven' };

export default async function AnalyticsPage() {
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  return (
    <AppShell active="analytics" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <ComingSoon title="Analytics" desc="Mesurez votre performance commerciale et celle de vos annonces." />
    </AppShell>
  );
}
