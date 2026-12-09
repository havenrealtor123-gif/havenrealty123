'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Ico } from '../lib/ui/icons';
import { Avatar } from '../lib/ui/primitives';
import { signout } from '../app/auth/actions';

export type ShellPage =
  | 'index'
  | 'properties'
  | 'leads'
  | 'pipeline'
  | 'calendar'
  | 'tasks'
  | 'analytics'
  | 'ai-assistant'
  | 'website'
  | 'settings'
  | 'profile'
  | 'inquiries';

type NavItem = { key: ShellPage; href: string; label: string; icon: string };

// Same order, labels and icons as the prototype's nav; hrefs point to the real routes.
const NAV_TOP: NavItem[] = [
  { key: 'index', href: '/', label: 'Dashboard', icon: 'grid' },
  { key: 'properties', href: '/properties', label: 'Propriétés', icon: 'building' },
  { key: 'leads', href: '/leads', label: 'Leads', icon: 'users' },
  { key: 'pipeline', href: '/pipeline', label: 'Pipeline', icon: 'pipeline' },
  { key: 'calendar', href: '/appointments', label: 'Calendrier', icon: 'calendar' },
  { key: 'tasks', href: '/tasks', label: 'Tâches', icon: 'tasks' },
  { key: 'analytics', href: '/analytics', label: 'Analytics', icon: 'chart' },
];
const NAV_BOTTOM: NavItem[] = [
  { key: 'ai-assistant', href: '/assistant', label: 'Assistant IA', icon: 'spark' },
  { key: 'website', href: '/website', label: 'Mon site web', icon: 'globe' },
  { key: 'settings', href: '/account', label: 'Paramètres', icon: 'settings' },
];
const ALL = [...NAV_TOP, ...NAV_BOTTOM];

export function AppShell({
  active,
  displayName,
  company,
  pendingTasks = 0,
  children,
}: {
  active: ShellPage;
  displayName: string;
  company: string;
  pendingTasks?: number;
  children: React.ReactNode;
}) {
  const [dark, setDark] = useState(false);

  // Apply persisted theme / collapse state after mount (avoids SSR mismatch).
  useEffect(() => {
    document.body.dataset.page = active;
    const theme = localStorage.getItem('haven-theme');
    const collapsed = localStorage.getItem('haven-collapsed') === '1';
    const isDark = theme === 'dark';
    setDark(isDark);
    document.body.classList.toggle('dark', isDark);
    document.body.classList.toggle('collapsed', collapsed);
    return () => {
      document.body.classList.remove('mobile-open');
    };
  }, [active]);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.body.classList.toggle('dark', next);
    localStorage.setItem('haven-theme', next ? 'dark' : 'light');
  };

  const toggleMenu = () => {
    if (window.innerWidth <= 760) {
      document.body.classList.toggle('mobile-open');
    } else {
      const collapsed = document.body.classList.toggle('collapsed');
      localStorage.setItem('haven-collapsed', collapsed ? '1' : '0');
    }
  };

  const closeMenu = () => document.body.classList.remove('mobile-open');

  const navLink = (n: NavItem) => (
    <Link
      key={n.key}
      href={n.href}
      title={n.label}
      className={active === n.key ? 'active' : ''}
      aria-current={active === n.key ? 'page' : undefined}
      onClick={closeMenu}
    >
      <Ico name={n.icon} />
      <span>{n.label}</span>
      {n.key === 'tasks' && pendingTasks > 0 ? <span className="count">{pendingTasks}</span> : null}
    </Link>
  );

  const currentLabel = active === 'profile' ? 'Mon profil' : ALL.find((n) => n.key === active)?.label ?? '';
  const firstName = displayName.split(' ')[0] || displayName;

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-head-element */}
      <link rel="stylesheet" href="/assets/css/style.css" precedence="haven-base" />
      <link rel="stylesheet" href="/assets/css/agent-profile.css" precedence="haven-profile" />
      <div className="shell">
        <div className="overlay" onClick={closeMenu} />
        <aside className="sidebar">
          <Link href="/" className="brand">
            <div className="brand-mark">
              <Ico name="home" />
            </div>
            <span className="brand-name">
              haven<span style={{ color: 'var(--primary)' }}>.</span>
            </span>
          </Link>
          <Link href="/account" className="workspace">
            <Avatar name={displayName} />
            <div className="copy">
              <div className="strong small">{company}</div>
              <div className="tiny muted">Espace personnel</div>
            </div>
            <Ico name="down" sm />
          </Link>
          <div className="nav-label">ESPACE DE TRAVAIL</div>
          <nav className="nav">
            {NAV_TOP.map(navLink)}
            <div className="nav-label">INTELLIGENCE &amp; COMPTE</div>
            {NAV_BOTTOM.map(navLink)}
          </nav>
          <div className="side-bottom">
            <div className="side-promo">
              <div className="inline" style={{ color: 'var(--primary)' }}>
                <Ico name="spark" sm />
                <strong className="small">Haven AI</strong>
              </div>
              <p className="muted">Concentrez-vous sur vos prochains deals.</p>
              <Link className="btn block" href="/assistant">
                <Ico name="arrow" />
                Ouvrir l’assistant
              </Link>
            </div>
            <div className="inline small muted" style={{ padding: '0 6px' }}>
              <Ico name="shield" sm />
              <span className="copy">Haven CRM</span>
            </div>
          </div>
        </aside>
        <main className="main">
          <header className="topbar">
            <div className="top-left">
              <button type="button" className="icon-btn" onClick={toggleMenu} title="Rétracter ou ouvrir le menu" aria-label="Rétracter ou ouvrir le menu">
                <Ico name="menu" />
              </button>
              <span className="crumb muted">
                Espace de travail <Ico name="chevron" sm />{' '}
                <strong style={{ color: 'var(--text)' }}>{currentLabel}</strong>
              </span>
            </div>
            <div className="top-right">
              <button type="button" className="btn search-trigger" title="Rechercher">
                <Ico name="search" />
                <span>Rechercher...</span>
                <span className="kbd">Ctrl K</span>
              </button>
              <button type="button" className="icon-btn" onClick={toggleTheme} title="Changer de thème" aria-label="Changer de thème">
                <Ico name={dark ? 'sun' : 'moon'} />
              </button>
              <button type="button" className="icon-btn" title="Notifications" aria-label="Notifications">
                <Ico name="bell" />
                <span className="dot" />
              </button>
              <Link className="inline top-profile-link" href="/profile" title="Voir mon profil" aria-label={`Voir le profil de ${displayName}`}>
                <Avatar name={displayName} />
                <span className="top-profile-name small strong">{firstName}</span>
              </Link>
              <form action={signout}>
                <button type="submit" className="icon-btn" title="Se déconnecter" aria-label="Se déconnecter">
                  <Ico name="logout" />
                </button>
              </form>
            </div>
          </header>
          <div className="content" id="content">
            {children}
          </div>
        </main>
      </div>
    </>
  );
}
