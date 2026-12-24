import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAgentMls } from '../../lib/mls/agent';
import { digest } from '../../lib/mls/crypto';

export const metadata: Metadata = { title: 'Connexion simulée — Haven' };

/** Stands in for the Flexmls sign-in page in demonstration mode. It asks for nothing and looks like nothing else. */
export default async function DemoSignIn({ searchParams }: PageProps<'/mls-demo'>) {
  const { state } = await searchParams;
  const agent = await getAgentMls();
  if (!agent) redirect('/auth/login');
  if (!agent.links.some((link) => link.config.mode === 'demo') || typeof state !== 'string') redirect('/account/flexmls');
  const code = `demo-code.${digest(`${agent.tenant}:${agent.userId}`).slice(0, 12)}`;
  return (
    <main style={{ maxWidth: 520, margin: '12vh auto', padding: 28, font: '16px/1.6 system-ui', border: '2px dashed #b78d48', borderRadius: 16 }}>
      <strong style={{ color: '#7a5a22' }}>SIMULATION HAVEN</strong>
      <h1 style={{ fontSize: 24, margin: '8px 0' }}>Connexion de démonstration</h1>
      <p>Ceci n’est pas Flexmls. En production, vous seriez ici sur le site officiel de Flexmls pour autoriser HAVEN. Aucun identifiant n’est demandé et toutes les annonces importées seront fictives.</p>
      <form action="/api/mls/callback" method="get" style={{ display: 'flex', gap: 12, marginTop: 20 }}>
        <input type="hidden" name="state" value={state} />
        <button name="code" value={code} style={{ padding: '10px 18px', borderRadius: 10, border: 0, background: '#24443a', color: '#fff', font: 'inherit' }}>Autoriser la démonstration</button>
        <button name="error" value="access_denied" style={{ padding: '10px 18px', borderRadius: 10, border: '1px solid #999', background: '#fff', font: 'inherit' }}>Refuser</button>
      </form>
    </main>
  );
}
