import type { Metadata } from 'next';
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

  return (
    <main style={{ maxWidth: 480, margin: '64px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ marginTop: 0 }}>Mon compte</h1>
      <p>
        Connecté en tant que <strong>{user.email}</strong>.
      </p>
      <form action={signout}>
        <button type="submit" style={{ padding: 10 }}>
          Se déconnecter
        </button>
      </form>
    </main>
  );
}
