'use client';

import { useEffect } from 'react';
import { applyPresentation, previewKey } from '../core/public-site';
import type { SiteConfig } from '../core/demo';

export function StudioLivePreview({ tenant, token, view }: { tenant: string; token: string; view: string }) {
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(previewKey(token)) ?? 'null') as { tenant?: string; site?: SiteConfig } | null;
      if (saved?.tenant !== tenant || !saved.site) return;
      const home = `/vitrine/${tenant}`;
      applyPresentation(saved.site, { tenant, route: view, preview: true, live: true, link: (page) => page === 'home' ? `${home}?studio=${encodeURIComponent(token)}` : `${home}?view=${encodeURIComponent(page)}&studio=${encodeURIComponent(token)}` });
    } catch { /* The public page remains available if browser storage is blocked. */ }
  }, [tenant, token, view]);
  return null;
}
