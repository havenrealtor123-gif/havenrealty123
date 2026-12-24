'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';

/** "Réessayer": asks the server for the current page again. */
export function RefreshButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" className="btn primary" disabled={pending} aria-busy={pending} onClick={() => start(() => router.refresh())}>
      {pending ? 'Nouvelle tentative…' : 'Réessayer'}
    </button>
  );
}
