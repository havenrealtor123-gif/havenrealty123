import Link from 'next/link';
import { getShellData } from '../lib/ui/shell-data';
import { Empty, PageHead } from '../lib/ui/primitives';
import { AppShell, type ShellPage } from './app-shell';

/** A record that does not exist, or that belongs to another workspace. */
export async function CrmNotFound({ active, text, href, back }: { active: ShellPage; text: string; href: string; back: string }) {
  const shell = await getShellData();
  const message = (
    <section className="card">
      <Empty
        action={
          <Link className="btn primary" href={shell ? href : '/auth/login'}>
            {shell ? back : 'Se connecter'}
          </Link>
        }
      >
        {text}
      </Empty>
    </section>
  );
  if (!shell) return message;
  return (
    <AppShell active={active} displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead title="Page introuvable" desc="Le lien est peut-être ancien ou incomplet." />
      {message}
    </AppShell>
  );
}
