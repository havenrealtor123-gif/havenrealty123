'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Ico } from '../../lib/ui/icons';
import { setSiteEnabled } from './actions';

export function StatusActions({
  enabled,
  vitrineHref,
  canEdit,
}: {
  enabled: boolean;
  vitrineHref: string;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const copy = async () => {
    try {
      const url = typeof window !== 'undefined' ? window.location.origin + vitrineHref : vitrineHref;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setError('');
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
      setError('Copie impossible. Ouvrez la vitrine pour copier son adresse.');
    }
  };

  const toggle = () => {
    start(async () => {
      const result = await setSiteEnabled(!enabled);
      if (!result.ok) {
        setError(result.error || 'Modification impossible.');
        return;
      }
      setError('');
      router.refresh();
    });
  };

  return (
    <>
      <button type="button" className="btn ghost" onClick={copy}>
        <Ico name="copy" /> {copied ? 'Lien copié' : 'Copier le lien public'}
      </button>
      {canEdit ? (
        <button type="button" className="btn ghost" onClick={toggle} disabled={pending}>
          <Ico name={enabled ? 'x' : 'check'} /> {enabled ? 'Désactiver le site' : 'Activer le site'}
        </button>
      ) : null}
      {error ? <span className="small" role="alert" style={{ color: '#c0262d' }}>{error}</span> : null}
    </>
  );
}
