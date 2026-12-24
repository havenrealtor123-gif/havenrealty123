'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { putSiteOnline } from './micropage-actions';

/** Put an already published site type back online. */
export function SwitchSite({ tenant, kind, label }: { tenant: string; kind: 'website' | 'micropage'; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  return (
    <>
      <button type="button" className="btn primary" disabled={pending} aria-busy={pending} onClick={() => start(async () => {
        const result = await putSiteOnline(tenant, kind);
        setError(result.ok ? '' : result.error);
        if (result.ok) router.refresh();
      })}>{pending ? 'Changement…' : label}</button>
      {error ? <span className="form-msg error" role="alert">{error}</span> : null}
    </>
  );
}
