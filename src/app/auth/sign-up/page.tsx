import type { Metadata } from 'next';
import Link from 'next/link';
import { SignUpForm } from './sign-up-form';

export const metadata: Metadata = { title: 'Créer un compte — Haven' };

export default function SignUpPage() {
  return (
    <main style={{ maxWidth: 360, margin: '64px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ marginTop: 0 }}>Créer un compte</h1>
      <SignUpForm />
      <p style={{ marginTop: 16 }}>
        Déjà un compte ? <Link href="/auth/login">Se connecter</Link>
      </p>
    </main>
  );
}
