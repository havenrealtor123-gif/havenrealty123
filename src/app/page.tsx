import { Suspense } from 'react';
import { Surface } from '../components/surface';
import { AppShell } from '../components/app-shell';
import { Dashboard, DashboardSkeleton } from './dashboard';
import { getShellData } from '../lib/ui/shell-data';

/**
 * Landing route.
 *
 * Signed-in users get the real CRM dashboard, rendered inside the shared app
 * shell (same design as the prototype). Anonymous visitors still get the public
 * demo surface, unchanged — which keeps the prototype's pixel tests
 * (tests/workflows.spec.ts) valid.
 */
export default async function Home() {
  const shell = await getShellData();
  if (!shell) return <Surface page="index" />;

  return (
    <AppShell active="index" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <Suspense fallback={<DashboardSkeleton displayName={shell.displayName} />}>
        <Dashboard displayName={shell.displayName} />
      </Suspense>
    </AppShell>
  );
}
