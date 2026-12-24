'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, ViewTransition } from 'react';
import Link, { useLinkStatus } from 'next/link';
import { Ico } from '../lib/ui/icons';
import { crmFonts } from '../lib/ui/fonts';
import { HavenMark } from '../lib/ui/roofline';
import { NavProgress } from './nav-progress';
import { InlineScript } from './inline-script';
import { NotificationsMenu, ProfileMenu } from './header-menus';
import { SearchPalette } from './search-palette';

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

const NAV: { label?: string; items: NavItem[] }[] = [
  {
    items: [
      { key: 'index', href: '/', label: 'Dashboard', icon: 'home' },
      { key: 'properties', href: '/properties', label: 'Propriétés', icon: 'building' },
      { key: 'leads', href: '/leads', label: 'Leads', icon: 'users' },
      { key: 'pipeline', href: '/pipeline', label: 'Pipeline', icon: 'pipeline' },
    ],
  },
  {
    label: 'Gestion',
    items: [
      { key: 'calendar', href: '/appointments', label: 'Calendrier', icon: 'calendar' },
      { key: 'tasks', href: '/tasks', label: 'Tâches', icon: 'tasks' },
      { key: 'inquiries', href: '/inquiries', label: 'Demandes', icon: 'inbox' },
      { key: 'analytics', href: '/analytics', label: 'Analytics', icon: 'chart' },
    ],
  },
  {
    label: 'Outils',
    items: [
      { key: 'ai-assistant', href: '/assistant', label: 'Assistant IA', icon: 'spark' },
      { key: 'website', href: '/website', label: 'Mon site web', icon: 'globe' },
      { key: 'profile', href: '/profile', label: 'Profil', icon: 'user' },
      { key: 'settings', href: '/account', label: 'Paramètres', icon: 'settings' },
    ],
  },
];

/** Below this width the menu is a drawer (same value in crm.css). */
const DRAWER = 960;

// Restores the theme and the collapsed menu before the first paint.
const RESTORE = `try{var b=document.body.classList;b.toggle('dark',localStorage.getItem('haven-theme')==='dark');b.toggle('collapsed',localStorage.getItem('haven-collapsed')==='1')}catch(e){}`;

// Where the active marker was on the previous page: every page mounts its own
// shell, so the marker starts from there and glides to its new place.
let lastMarker: number | null = null;

/** Immediate feedback on the clicked item while the next page loads. */
function PendingHint() {
  const { pending } = useLinkStatus();
  return <i className={`nav-pending ${pending ? 'on' : ''}`} aria-hidden="true" />;
}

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
  const [drawer, setDrawer] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);

  const placeMarker = useCallback(() => {
    const link = nav.current?.querySelector<HTMLElement>('a.active');
    if (!link || !marker.current) return null;
    marker.current.style.height = `${link.offsetHeight}px`;
    marker.current.style.transform = `translateY(${link.offsetTop}px)`;
    marker.current.style.opacity = '1';
    return link.offsetTop;
  }, []);

  useLayoutEffect(() => {
    document.body.dataset.page = active;
    const isDark = localStorage.getItem('haven-theme') === 'dark';
    setDark(isDark);
    document.body.classList.toggle('dark', isDark);
    document.body.classList.toggle('collapsed', localStorage.getItem('haven-collapsed') === '1');

    const top = placeMarker();
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (top !== null && lastMarker !== null && lastMarker !== top && !still) {
      marker.current?.animate(
        [{ transform: `translateY(${lastMarker}px)` }, { transform: `translateY(${top}px)` }],
        { duration: 380, easing: 'cubic-bezier(.3,1.25,.5,1)' },
      );
    }
    if (top !== null) lastMarker = top;
  }, [active, placeMarker]);

  // Fonts and the collapsed menu change the height of the items.
  useEffect(() => {
    if (!nav.current) return;
    const observer = new ResizeObserver(() => {
      const top = placeMarker();
      if (top !== null) lastMarker = top;
    });
    observer.observe(nav.current);
    return () => observer.disconnect();
  }, [placeMarker]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!drawer) return;
    const button = menuButton.current;
    nav.current?.querySelector<HTMLElement>('a')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawer(false);
    };
    const onResize = () => {
      if (window.innerWidth > DRAWER) setDrawer(false);
    };
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      button?.focus();
    };
  }, [drawer]);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.body.classList.toggle('dark', next);
    localStorage.setItem('haven-theme', next ? 'dark' : 'light');
  };

  const toggleMenu = () => {
    if (window.innerWidth <= DRAWER) {
      setDrawer((open) => !open);
    } else {
      const collapsed = document.body.classList.toggle('collapsed');
      localStorage.setItem('haven-collapsed', collapsed ? '1' : '0');
    }
  };

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-head-element */}
      <link rel="stylesheet" href="/assets/css/style.css" precedence="haven-base" />
      <link rel="stylesheet" href="/assets/css/agent-profile.css" precedence="haven-profile" />
      <link rel="stylesheet" href="/assets/css/crm.css" precedence="haven-crm" />
      <InlineScript html={RESTORE} />
      <div className={`shell hv ${crmFonts} ${drawer ? 'drawer-open' : ''}`}>
        <NavProgress />
        <a className="skip-link" href="#content">
          Aller au contenu
        </a>
        <div className="overlay" onClick={() => setDrawer(false)} />
        <aside className="sidebar">
          <Link href="/" className="brand" aria-label="Haven, retour au dashboard">
            <HavenMark />
            <span className="brand-name">
              HAVEN
              <small>CRM Immobilier</small>
            </span>
          </Link>
          <nav className="nav" aria-label="Navigation principale" ref={nav}>
            <span className="nav-marker" ref={marker} aria-hidden="true" />
            {NAV.map((group, i) => (
              <div className="nav-group" key={group.label ?? i}>
                {group.label ? <div className="nav-label">{group.label}</div> : null}
                {group.items.map((n) => (
                  <Link
                    key={n.key}
                    href={n.href}
                    title={n.label}
                    className={active === n.key ? 'active' : ''}
                    aria-current={active === n.key ? 'page' : undefined}
                    onClick={() => setDrawer(false)}
                  >
                    <Ico name={n.icon} />
                    <span>{n.label}</span>
                    {n.key === 'tasks' && pendingTasks > 0 ? (
                      <span className="count" aria-label={`${pendingTasks} tâche(s) en cours`}>
                        {pendingTasks}
                      </span>
                    ) : null}
                    <PendingHint />
                  </Link>
                ))}
              </div>
            ))}
          </nav>
          <div className="side-bottom">
            <div className="hv-promo">
              <strong>HAVEN Pro</strong>
              <p>Développez votre portefeuille immobilier.</p>
              <Link className="btn gold" href="/account#abonnement" onClick={() => setDrawer(false)}>
                Voir mon offre
                <Ico name="arrow" sm />
              </Link>
            </div>
          </div>
        </aside>
        <main className="main">
          <div className="hv-villa" aria-hidden="true" />
          <header className={`topbar ${scrolled ? 'scrolled' : ''}`}>
            <div className="top-left">
              <button
                type="button"
                className="icon-btn"
                ref={menuButton}
                onClick={toggleMenu}
                title="Rétracter ou ouvrir le menu"
                aria-label="Rétracter ou ouvrir le menu"
              >
                <Ico name="menu" />
              </button>
              <SearchPalette />
            </div>
            <div className="top-right">
              <button
                type="button"
                role="switch"
                aria-checked={dark}
                className="theme-switch"
                onClick={toggleTheme}
                title="Changer de thème"
                aria-label="Mode sombre"
              >
                <Ico name="sun" sm />
                <Ico name="moon" sm />
              </button>
              <NotificationsMenu />
              <ProfileMenu name={displayName} company={company} />
            </div>
          </header>
          <ViewTransition name="hv-content" share="hv-page" default="none">
            <div className="content" id="content" tabIndex={-1}>
              {children}
            </div>
          </ViewTransition>
        </main>
      </div>
    </>
  );
}
