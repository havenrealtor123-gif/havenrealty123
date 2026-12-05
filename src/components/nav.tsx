'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const links = [
  { href: '/properties', label: 'Propriétés' },
  { href: '/leads', label: 'Leads' },
  { href: '/tasks', label: 'Tâches' },
  { href: '/appointments', label: 'Rendez-vous' },
  { href: '/inquiries', label: 'Demandes' },
  { href: '/assistant', label: 'Assistant IA' },
  { href: '/account', label: 'Compte' },
];

export function Nav() {
  const pathname = usePathname();

  return (
    <nav
      style={{
        display: 'flex',
        gap: 16,
        alignItems: 'center',
        padding: '12px 0',
        marginBottom: 16,
        borderBottom: '1px solid #e5e5e5',
      }}
    >
      <span style={{ fontWeight: 700 }}>Haven</span>
      {links.map((l) => {
        const active = pathname === l.href;
        return (
          <Link
            key={l.href}
            href={l.href}
            style={{
              textDecoration: 'none',
              color: active ? '#111' : '#555',
              fontWeight: active ? 700 : 400,
              borderBottom: active ? '2px solid #111' : '2px solid transparent',
              paddingBottom: 2,
            }}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
