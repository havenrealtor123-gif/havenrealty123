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
        <>
          Pas encore de compte ? <Link href="/auth/sign-up">Créer un compte</Link>
        </>
      }
    >
      {error === 'confirmation' ? (
        <div className="form-msg error" role="alert">
          Le lien de confirmation est invalide ou a expiré. Reconnectez-vous ou redemandez un lien.
        </div>
      ) : null}
      <LoginForm />
    </AuthLayout>
  );
}
