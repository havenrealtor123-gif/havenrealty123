import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '../../../components/app-shell';
import { getShellData } from '../../../lib/ui/shell-data';
import { PageHead, Card } from '../../../lib/ui/primitives';
import { Ico } from '../../../lib/ui/icons';
import { PropertyForm } from '../property-form';

export const metadata: Metadata = { title: 'Ajouter une propriété — Haven' };

export default async function NewPropertyPage() {
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');

  return (
    <AppShell active="properties" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Ajouter une propriété"
        desc="Renseignez les informations de votre annonce immobilière."
        actions={
          <Link className="btn" href="/properties">
            <Ico name="left" />
            Retour
          </Link>
        }
      />
      <div className="grid two">
        <div className="stack">
          <Card title="Informations principales">
            <PropertyForm />
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
