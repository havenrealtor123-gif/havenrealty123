import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { AppShell } from '../components/app-shell';
import { Dashboard, DashboardSkeleton } from './dashboard';
import { getShellData } from '../lib/ui/shell-data';

/**
 * Landing route.
 *
 * Signed-in users get the real CRM dashboard, rendered inside the shared app
 * shell. Anonymous visitors go to the sign-in page. The public demo keeps its own
 * addresses (/index.html, /login.html…), which its pixel tests use
 * (tests/workflows.spec.ts).
 */
export default async function Home() {
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');

  return (
    <AppShell active="index" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <Suspense fallback={<DashboardSkeleton displayName={shell.displayName} />}>
        <Dashboard displayName={shell.displayName} />
      </Suspense>
    </AppShell>
  );
}
