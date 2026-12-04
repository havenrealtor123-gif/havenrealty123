import type { Metadata } from 'next';
import Link from 'next/link';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Connexion — Haven' };

export default async function LoginPage({ searchParams }: PageProps<'/auth/login'>) {
  const { error } = await searchParams;

  return (
    <main style={{ maxWidth: 360, margin: '64px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ marginTop: 0 }}>Connexion</h1>
      {error === 'confirmation' && (
        <p style={{ color: '#c0262d' }}>
          Le lien de confirmation est invalide ou a expiré. Reconnecte-toi ou redemande un lien.
        </p>
      )}
      <LoginForm />
      <p style={{ marginTop: 16 }}>
        Pas encore de compte ? <Link href="/auth/sign-up">Créer un compte</Link>
      </p>
    </main>
  );
}
