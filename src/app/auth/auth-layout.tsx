import type { ReactNode } from 'react';
import Link from 'next/link';
import { Ico } from '../../lib/ui/icons';
import { AuthChrome } from './auth-chrome';

const BENEFITS: [string, string][] = [
  ['building', 'Gérez votre portefeuille'],
  ['users', 'Suivez chaque opportunité'],
  ['globe', 'Publiez sur votre site immobilier'],
];

/** Two-column auth layout, reproducing the prototype's login screen (brand panel
 * on the left, card on the right). Reused by login and sign-up. */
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
      {/* eslint-disable-next-line @next/next/no-head-element */}
      <link rel="stylesheet" href="/assets/css/style.css" precedence="haven-base" />
      <AuthChrome />
      <main className="v2-login">
        <section className="v2-login-brand">
          <Link href="/" className="brand">
            <div className="brand-mark">
              <Ico name="home" />
            </div>
            <span className="brand-name">
              haven<span style={{ color: 'var(--primary)' }}>.</span>
            </span>
          </Link>
          <div className="v2-login-intro">
            <span className="badge purple">REAL ESTATE CRM</span>
            <h1>
              Votre activité.
              <br />
              Un seul espace.
            </h1>
            <p>Propriétés, prospects et site immobilier, réunis dans votre espace de travail.</p>
            <div className="v2-login-benefits">
              {BENEFITS.map(([icon, label]) => (
                <div key={label}>
                  <Ico name={icon} /> {label}
                </div>
              ))}
            </div>
          </div>
          <p className="small muted">Haven CRM</p>
        </section>

        <section className="v2-login-main">
          <div className="v2-login-card card pad">
            <span className="kpi-icon">
              <Ico name="lock" />
            </span>
            <h1>{title}</h1>
            <p className="muted">{subtitle}</p>
            {children}
            <hr className="divider" />
            {footer}
          </div>
        </section>
      </main>
    </>
  );
}
