import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { signout } from '../auth/actions';

export const metadata: Metadata = { title: 'Mon compte — Haven' };

/**
 * Protected page. The auth check runs here, next to the data, rather than in a
 * layout (layouts don't re-render on every navigation). An unauthenticated
 * visitor is redirected to the login page.
 */
export default async function AccountPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/auth/login');
  }

  // The user's tenants, visible only through their membership (RLS).
  const { data: memberships } = await supabase
    .from('tenant_members')
    .select('role, tenants(name, plan)');

  // A tenant_members row embeds its tenant (to-one). Without generated DB types
  // supabase-js widens the embed to an array, so cast through `unknown`.
  type Membership = { role: string; tenants: { name: string; plan: string } | null };
  const tenants = (memberships ?? []) as unknown as Membership[];

  return (
    <main style={{ maxWidth: 480, margin: '64px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ marginTop: 0 }}>Mon compte</h1>
      <p>
        Connecté en tant que <strong>{user.email}</strong>.
      </p>

      <h2 style={{ fontSize: 18 }}>Mes espaces</h2>
      {tenants.length === 0 ? (
        <p>Aucun espace associé à ce compte.</p>
      ) : (
        <ul style={{ paddingLeft: 18 }}>
          {tenants.map((m, i) => (
            <li key={i}>
              <strong>{m.tenants?.name ?? '—'}</strong> — rôle {m.role}
              {m.tenants?.plan ? ` · plan ${m.tenants.plan}` : ''}
            </li>
          ))}
        </ul>
      )}

      <p style={{ marginTop: 16, display: 'flex', gap: 16 }}>
        <Link href="/properties">→ Mes propriétés</Link>
        <Link href="/leads">→ Mes leads</Link>
      </p>

      <form action={signout} style={{ marginTop: 16 }}>
        <button type="submit" style={{ padding: 10 }}>
          Se déconnecter
        </button>
      </form>
    </main>
  );
}
