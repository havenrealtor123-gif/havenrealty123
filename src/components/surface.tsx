'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { StudioPanel } from './studio';
import { CatalogPanel } from './catalog-panel';
import { MlsPanel } from './mls-panel';
import * as publicSite from '../core/public-site';
import type { AdminContext, AgentContext } from '../core/demo';

declare global {
  interface Window { HavenPresentation?: typeof publicSite }
}

type Mount = { node: HTMLElement; agent?: AgentContext; admin?: AdminContext; mls?: boolean };

const loaders = new Map<string, Promise<void>>();
function loadScript(src: string) {
  const existing = loaders.get(src);
  if (existing) return existing;
  const loaded = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve(); script.onerror = reject;
    document.head.append(script);
  });
  loaders.set(src, loaded);
  return loaded;
}

export function Surface({ page }: { page: string }) {
  const [mount, setMount] = useState<Mount>();
  const [error, setError] = useState(false);
  const admin = page === 'admin';
  const website = page === 'public-preview';

  useEffect(() => {
    document.body.dataset.page = page;
    window.HavenPresentation = publicSite;
    let disposed = false;
    const mounted = (event: Event) => setMount((event as CustomEvent<Mount>).detail);
    window.addEventListener('haven:mount', mounted);
    async function boot() {
      const scripts = ['/assets/js/platform.js', admin ? '/admin/admin.js' : '/assets/js/app.js'];
      if (website) scripts.push('/assets/website/site.js');
      for (const src of scripts) {
        if (disposed) return;
        await loadScript(src);
      }
    }
    void boot().catch(() => { if (!disposed) setError(true); });
    return () => { disposed = true; window.removeEventListener('haven:mount', mounted); };
  }, [page, admin, website]);

  return <>
    <link rel="stylesheet" href="/assets/css/style.css" precedence="haven-base" />
    {admin && <link rel="stylesheet" href="/admin/admin.css" precedence="haven-admin" />}
    {admin && <link rel="stylesheet" href="/admin/profile.css" precedence="haven-admin-profile" />}
    {website && <link rel="stylesheet" href="/assets/website/site.css" precedence="haven-website" />}
    {website && <link rel="stylesheet" href="/assets/website/templates.css" precedence="haven-templates" />}
    {(admin || page === 'website') && <link rel="stylesheet" href="/assets/css/studio.css" precedence="haven-studio" />}
    {admin ? <><div id="admin" /><dialog id="modal" /><div id="toast" aria-live="polite" /></>
      : <><div id="app" /><div id="modal-root" /><div id="toast-root" aria-live="polite" /></>}
    {error && <p role="alert">HAVEN n’a pas pu charger ses ressources. Rechargez la page.</p>}
    <noscript>Activez JavaScript pour utiliser le prototype Haven.</noscript>
    {mount?.agent && createPortal(<StudioPanel context={mount.agent} />, mount.node)}
    {mount?.mls && createPortal(<MlsPanel />, mount.node)}
    {mount?.admin && createPortal(<CatalogPanel context={mount.admin} />, mount.node)}
  </>;
}
