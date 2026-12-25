import type { ReactNode } from 'react';
import Link from 'next/link';
import { crmFonts } from '../../lib/ui/fonts';
import { Ico } from '../../lib/ui/icons';
import { HavenMark } from '../../lib/ui/roofline';
import { AuthTheme } from './auth-theme';

const BENEFITS: [string, string][] = [
  ['building', 'Gérez votre portefeuille'],
  ['users', 'Suivez chaque opportunité'],
  ['globe', 'Publiez sur votre site immobilier'],
];

/** Two-column sign-in layout: villa panel on the left, form on the right. Same
 * composition as the Platform Admin's, with the CRM's own styles. Reused by login
 * and sign-up. */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <>
      {/* Same stylesheets in the same order as AppShell: they stay loaded after the sign-in. */}
      <link rel="stylesheet" href="/assets/css/style.css" precedence="haven-base" />
      <link rel="stylesheet" href="/assets/css/agent-profile.css" precedence="haven-profile" />
      <link rel="stylesheet" href="/assets/css/crm.css" precedence="haven-crm" />
      <link rel="stylesheet" href="/assets/css/auth.css" precedence="haven-auth" />
      <main className={`hv hv-auth ${crmFonts}`}>
        <section className="auth-villa">
          <Link href="/" className="brand" aria-label="Haven, retour à l’accueil">
            <HavenMark />
            <span className="brand-name">
              HAVEN
              <small>CRM Immobilier</small>
            </span>
          </Link>
          <div className="auth-intro">
            <h2>
              Votre activité.
              <br />
              Un seul espace.
            </h2>
            <p>Propriétés, prospects et site immobilier, réunis dans votre espace de travail.</p>
            <ul>
              {BENEFITS.map(([icon, label]) => (
                <li key={label}>
                  <Ico name={icon} /> {label}
                </li>
              ))}
            </ul>
          </div>
          <p className="auth-sign">Haven CRM</p>
        </section>

        <section className="auth-main">
          <AuthTheme />
          <div className="auth-card">
            <div>
              <h1>{title}</h1>
              <p className="muted">{subtitle}</p>
            </div>
            {children}
            <p className="auth-foot">{footer}</p>
          </div>
        </section>
      </main>
    </>
  );
}
