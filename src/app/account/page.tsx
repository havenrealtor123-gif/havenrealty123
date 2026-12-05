import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { Nav } from '../../components/nav';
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

  // Dashboard counters. `head: true` with an exact count returns the number of
  // rows without fetching them; RLS keeps each count scoped to the user's tenant.
  const nowIso = new Date().toISOString();
  const [propsRes, pubRes, leadsRes, tasksRes, apptRes, inqRes] = await Promise.all([
    supabase.from('properties').select('*', { count: 'exact', head: true }),
    supabase.from('properties').select('*', { count: 'exact', head: true }).eq('published', true),
    supabase.from('leads').select('*', { count: 'exact', head: true }),
    supabase.from('tasks').select('*', { count: 'exact', head: true }),
    supabase.from('appointments').select('*', { count: 'exact', head: true }).gte('starts_at', nowIso),
    supabase.from('inquiries').select('*', { count: 'exact', head: true }),
  ]);

  const cards = [
    { href: '/properties', label: 'Propriétés', value: propsRes.count ?? 0, sub: `${pubRes.count ?? 0} publiées` },
    { href: '/leads', label: 'Leads', value: leadsRes.count ?? 0, sub: '' },
    { href: '/tasks', label: 'Tâches', value: tasksRes.count ?? 0, sub: '' },
    { href: '/appointments', label: 'RDV à venir', value: apptRes.count ?? 0, sub: '' },
    { href: '/inquiries', label: 'Demandes', value: inqRes.count ?? 0, sub: '' },
  ];

  const card: React.CSSProperties = {
    display: 'block',
    textDecoration: 'none',
    color: 'inherit',
    border: '1px solid #e5e5e5',
    borderRadius: 8,
    padding: 16,
  };

  return (
    <main style={{ maxWidth: 640, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <h1 style={{ marginTop: 0 }}>Mon compte</h1>
      <p>
        Connecté en tant que <strong>{user.email}</strong>.
      </p>

      <h2 style={{ fontSize: 18 }}>Tableau de bord</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 12 }}>
        {cards.map((c) => (
          <Link key={c.href} href={c.href} style={card}>
            <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1 }}>{c.value}</div>
            <div style={{ marginTop: 6, color: '#555' }}>{c.label}</div>
            {c.sub ? <div style={{ marginTop: 2, fontSize: 13, color: '#888' }}>{c.sub}</div> : null}
          </Link>
        ))}
      </div>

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

      <form action={signout} style={{ marginTop: 16 }}>
        <button type="submit" style={{ padding: 10 }}>
          Se déconnecter
        </button>
      </form>
    </main>
  );
}
