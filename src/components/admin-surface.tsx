'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { crmFonts } from '../lib/ui/fonts';
import type { AdminContext } from '../core/demo';
import { CatalogPanel } from './catalog-panel';
import { InlineScript } from './inline-script';
import { MlsPanel } from './mls-panel';

type Mount = { node: HTMLElement; admin?: AdminContext; mls?: boolean };

// Restores the theme before the first paint. The Admin keeps its own preference.
const RESTORE = `try{document.body.classList.toggle('dark',localStorage.getItem('haven-admin-theme')==='dark')}catch(e){}`;

const loaded = new Map<string, Promise<void>>();
function loadScript(src: string) {
  const known = loaded.get(src);
  if (known) return known;
  const loading = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve();
    script.onerror = reject;
    document.head.append(script);
  });
  loaded.set(src, loading);
  return loading;
}

/**
 * Platform Admin. It has its own stylesheet and scripts (public/admin) and loads none of
 * the agent CRM's, so neither space can change the look of the other. Only the typefaces
 * and the villa photographs are common to both.
 */
export function AdminSurface() {
  const [mount, setMount] = useState<Mount>();
  const [error, setError] = useState(false);

  useEffect(() => {
    document.body.dataset.page = 'admin';
    let disposed = false;
    const mounted = (event: Event) => setMount((event as CustomEvent<Mount>).detail);
    window.addEventListener('haven:mount', mounted);
    void (async () => {
      for (const src of ['/admin/ui.js', '/admin/admin.js']) {
        if (disposed) return;
        await loadScript(src);
      }
    })().catch(() => { if (!disposed) setError(true); });
    return () => { disposed = true; window.removeEventListener('haven:mount', mounted); };
  }, []);

  return (
    <div className={`ha ${crmFonts}`}>
      <link rel="stylesheet" href="/admin/admin.css" precedence="haven-admin" />
      <InlineScript html={RESTORE} />
      <div id="admin" />
      <dialog id="modal" />
      <div id="toast" aria-live="polite" />
      {error && <p role="alert" className="a-boot">HAVEN n’a pas pu charger ses ressources. Rechargez la page.</p>}
      <noscript>Activez JavaScript pour utiliser Haven Admin.</noscript>
      {mount?.mls && createPortal(<MlsPanel />, mount.node)}
      {mount?.admin && createPortal(<CatalogPanel context={mount.admin} />, mount.node)}
    </div>
  );
}
