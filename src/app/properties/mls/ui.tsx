import type { ReactNode } from 'react';
import Link from 'next/link';
import { PropertyThumb } from '../../../components/property-thumb';
import type { AgentMls } from '../../../lib/mls/agent';
import { fromSquareFeet, HIDDEN_ADDRESS } from '../../../lib/mls/convert';
import type { NormalizedListing } from '../../../lib/mls/types';
import { money, surface, type AgentLocale } from '../../../lib/ui/format';
import { Ico } from '../../../lib/ui/icons';
import { Badge, StatusBadge } from '../../../lib/ui/primitives';

/** Nothing at all for an agent without MLS: the page stays as it always was. */
export function MlsTabs({ agent, tab }: { agent: AgentMls | null; tab: 'own' | 'mls' | 'saved' }) {
  if (!agent?.features.mls_connect || !agent.links.length) return null;
  const tabs = [['own', '/properties', 'building', 'Mes propriétés'], ...(agent.features.mls_explorer ? [['mls', '/properties/mls', 'search', 'Recherche MLS'], ['saved', '/properties/saved', 'heart', 'Annonces suivies']] : [])];
  return (
    <nav className="jump" aria-label="Propriétés et MLS">
      {tabs.map(([key, href, icon, label]) => <Link key={key} href={href} aria-current={key === tab ? 'page' : undefined}><Ico name={icon} sm /> {label}</Link>)}
    </nav>
  );
}

export const mlsPrice = (l: NormalizedListing, currency: string) => `${money(l.price, currency)}${l.transaction === 'Location' ? ' /mois' : ''}`;
export const mlsPlace = (l: NormalizedListing) => l.address ?? HIDDEN_ADDRESS;

export function MlsCard({ l, locale, currency, demo, children }: { l: NormalizedListing; locale: AgentLocale; /** Of the MLS, whatever the agent's profile says. */ currency: string; demo: boolean; children?: ReactNode }) {
  const href = `/properties/mls/${encodeURIComponent(l.key)}`;
  return (
    <article className="card property-card">
      <Link href={href} aria-label={`Voir ${mlsPlace(l)}, ${l.city}`}>
        <div className="house"><PropertyThumb id={l.key} address={mlsPlace(l)} photo={l.photos[0]?.thumb || l.photos[0]?.url} /><StatusBadge value={l.status} /></div>
      </Link>
      <div className="pad">
        <h2>{mlsPrice(l, currency)}</h2>
        <div className="inline v2-pub-line"><Badge tone={demo ? 'amber' : 'purple'}>{demo ? 'MLS · Démonstration' : 'MLS'}</Badge><span className="small muted">{l.transaction}</span></div>
        <strong><Link href={href}>{mlsPlace(l)}</Link></strong>
        <div className="muted small">{l.type} · {l.city}{l.zip ? ` ${l.zip}` : ''}</div>
        <div className="inline muted small"><Ico name="bed" sm /> {l.bedrooms ?? '—'} <Ico name="size" sm /> {surface(fromSquareFeet(l.squareFeet, locale.unit), locale.unit)}</div>
        <p className="tiny muted" style={{ margin: '8px 0' }}>N° {l.number} · {l.office || 'Agence non communiquée'}</p>
        {children}
      </div>
    </article>
  );
}
