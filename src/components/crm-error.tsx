'use client';

import { useEffect, useTransition } from 'react';
import Link from 'next/link';
import { crmFonts } from '../lib/ui/fonts';
import { ErrorState } from '../lib/ui/primitives';

/** Unexpected failure of a CRM page. Next passes `retry`, which loads the page again. */
export function CrmError({ error, retry }: { error: unknown; retry: () => void }) {
  const [pending, start] = useTransition();
  useEffect(() => console.error(error), [error]);
  return (
    <>
      <link rel="stylesheet" href="/assets/css/style.css" precedence="haven-base" />
      <link rel="stylesheet" href="/assets/css/crm.css" precedence="haven-crm" />
      <main className={`hv crm-alone ${crmFonts}`}>
        <ErrorState
          action={
            <div className="inline">
              <button type="button" className="btn primary" disabled={pending} aria-busy={pending} onClick={() => start(() => retry())}>
                Réessayer
              </button>
              <Link className="btn" href="/">
                Retour au dashboard
              </Link>
            </div>
          }
        >
          Cette page n’a pas pu s’afficher. Vos données ne sont pas perdues.
        </ErrorState>
      </main>
    </>
  );
}
