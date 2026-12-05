import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthLayout } from '../auth-layout';
import { SignUpForm } from './sign-up-form';

export const metadata: Metadata = { title: 'Créer un compte — Haven' };

export default function SignUpPage() {
  return (
    <AuthLayout
      title="Créer votre compte"
      subtitle="Lancez votre espace immobilier Haven."
      footer={
        <p className="small muted" style={{ margin: 0 }}>
          Déjà un compte ? <Link href="/auth/login">Se connecter</Link>
        </p>
      }
    >
      <SignUpForm />
    </AuthLayout>
  );
}
