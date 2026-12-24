'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { Ico } from '../../lib/ui/icons';

const TABS = [
  ['overview', '/website', 'grid', 'Vue d’ensemble'],
  ['modeles', '/website?tab=modeles', 'image', 'Modèles de site'],
  ['perso', '/website?tab=perso', 'edit', 'Personnalisation'],
  ['domains', '/website?tab=domains', 'globe', 'Domaines'],
  ['studio', '/website?tab=studio', 'spark', 'Studio'],
];

export function Tabs({ tab, search = false }: { tab: string; search?: boolean }) {
  const nav = useRef<HTMLElement>(null);
  // On a phone the tabs scroll sideways: bring the current one into view.
  useEffect(() => {
    const el = nav.current?.querySelector<HTMLElement>('.active');
    if (el && nav.current) nav.current.scrollLeft = el.offsetLeft - (nav.current.clientWidth - el.offsetWidth) / 2;
  }, [tab]);
  return (
    <nav className="v3-site-tabs" aria-label="Sections du site web" ref={nav} style={search ? { gridTemplateColumns: 'repeat(6, minmax(0, 1fr))' } : undefined}>
      {[...TABS, ...(search ? [['recherche', '/website?tab=recherche', 'search', 'Recherche']] : [])].map(([key, href, icon, label]) => (
        <Link key={key} href={href} className={tab === key ? 'active' : undefined} aria-current={tab === key ? 'page' : undefined}>
          <Ico name={icon} /> {label}
        </Link>
      ))}
    </nav>
  );
}
