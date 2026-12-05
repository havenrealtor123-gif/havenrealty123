import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthLayout } from '../auth-layout';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Connexion — Haven' };

export default async function LoginPage({ searchParams }: PageProps<'/auth/login'>) {
  const { error } = await searchParams;

  return (
    <AuthLayout
      title="Bienvenue sur Haven"
      subtitle="Connectez-vous à votre espace immobilier."
      footer={
        <p className="small muted" style={{ margin: 0 }}>
          Pas encore de compte ? <Link href="/auth/sign-up">Créer un compte</Link>
        </p>
      }
    >
      {error === 'confirmation' ? (
        <div className="notice" style={{ marginBottom: 12, color: '#c0262d' }}>
          Le lien de confirmation est invalide ou a expiré. Reconnectez-vous ou redemandez un lien.
        </div>
      ) : null}
      <LoginForm />
    </AuthLayout>
  );
}
