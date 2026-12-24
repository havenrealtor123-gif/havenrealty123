'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';

/** "Réessayer": asks the server for the current page again. */
export function RefreshButton({ label = 'Réessayer', className = 'btn primary' }: { label?: string; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" className={className} disabled={pending} aria-busy={pending} onClick={() => start(() => router.refresh())}>
      {pending ? 'Nouvelle tentative…' : label}
    </button>
  );
}
