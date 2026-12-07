'use client';

import { useEffect, useState } from 'react';
import { Surface } from '../../components/surface';

/** Mount the legacy visual renderer only after its local tenant context exists. */
export default function StudioPreviewPage() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const tenant = new URLSearchParams(location.search).get('tenant');
    const token = new URLSearchParams(location.search).get('studio');
    if (!tenant || !token) return;
    try {
      const key = 'haven-platform-v1';
      const platform = JSON.parse(localStorage.getItem(key) ?? 'null') ?? { tenants: [], audit: [] };
      if (!Array.isArray(platform.tenants)) platform.tenants = [];
      if (!platform.tenants.some((item: { id: string }) => item.id === tenant)) {
        platform.tenants.push({ id: tenant, slug: tenant, company: 'Haven Realty', name: 'Agent', email: 'preview@haven.local', plan: 'Professional', status: 'Actif', subscription: 'Actif', siteStatus: 'Actif', created: new Date().toISOString() });
        localStorage.setItem(key, JSON.stringify(platform));
      }
      setReady(true);
    } catch { setReady(false); }
  }, []);
  return ready ? <Surface page="public-preview" /> : <p role="alert">Aperçu indisponible : stockage du navigateur bloqué.</p>;
}
