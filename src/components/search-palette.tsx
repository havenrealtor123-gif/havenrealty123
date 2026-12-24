'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Ico } from '../lib/ui/icons';

type Results = {
  properties: { id: string; address: string; city: string; type: string; status: string }[];
  leads: { id: string; name: string; email: string; phone: string; stage: string }[];
};
type Hit = { href: string; icon: string; title: string; detail: string; group: string };

/** Header search over the agent's own listings and leads, opened with Ctrl/⌘ + K. */
export function SearchPalette() {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [current, setCurrent] = useState(0);

  const show = () => {
    if (!dialog.current?.open) dialog.current?.showModal();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        show();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const term = q.trim();
  useEffect(() => {
    if (term.length < 2) {
      setHits([]);
      setState('idle');
      return;
    }
    setState('loading');
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(`/api/crm/search?q=${encodeURIComponent(term)}`, { signal: abort.signal });
        if (!r.ok) throw new Error();
        const data = (await r.json()) as Results;
        setHits([
          ...data.properties.map((p) => ({
            href: `/properties/${p.id}`,
            icon: 'building',
            title: p.address,
            detail: [p.type, p.city, p.status].filter(Boolean).join(' · '),
            group: 'Propriétés',
          })),
          ...data.leads.map((l) => ({
            href: `/leads/${l.id}`,
            icon: 'users',
            title: l.name,
            detail: [l.email, l.phone, l.stage].filter(Boolean).join(' · '),
            group: 'Leads',
          })),
        ]);
        setCurrent(0);
        setState('done');
      } catch {
        if (!abort.signal.aborted) {
          setHits([]);
          setState('error');
        }
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [term]);

  const go = (hit?: Hit) => {
    if (!hit) return;
    dialog.current?.close();
    router.push(hit.href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (hits.length) setCurrent((i) => (i + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length);
    } else if (e.key === 'Enter' && state === 'done') {
      e.preventDefault();
      go(hits[current]);
    }
  };

  useEffect(() => {
    document.getElementById(`hv-hit-${current}`)?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  return (
    <>
      <button type="button" className="search-trigger" onClick={show} aria-label="Rechercher un bien ou un lead" aria-keyshortcuts="Control+K Meta+K">
        <Ico name="search" />
        <span>Rechercher un bien, un lead…</span>
        <span className="kbd">Ctrl K</span>
      </button>
      <dialog
        ref={dialog}
        className="hv-palette"
        aria-label="Recherche"
        onClose={() => setQ('')}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        <div className="hv-palette-box">
          <div className="hv-palette-field">
            <Ico name="search" />
            <input
              type="text"
              value={q}
              autoFocus
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Adresse, ville, nom, e-mail, téléphone…"
              role="combobox"
              aria-expanded={hits.length > 0}
              aria-controls="hv-hits"
              aria-activedescendant={hits.length ? `hv-hit-${current}` : undefined}
              aria-label="Rechercher un bien ou un lead"
              autoComplete="off"
              maxLength={80}
            />
            <button type="button" className="kbd" onClick={() => dialog.current?.close()} aria-label="Fermer la recherche">
              Échap
            </button>
          </div>
          <div className="hv-palette-list" id="hv-hits" role="listbox" aria-label="Résultats" aria-busy={state === 'loading'}>
            {hits.map((h, i) => (
              <div key={h.href} role="presentation">
                {i === 0 || hits[i - 1].group !== h.group ? (
                  <div className="hv-panel-label" role="presentation">
                    {h.group}
                  </div>
                ) : null}
                <div
                  id={`hv-hit-${i}`}
                  role="option"
                  aria-selected={i === current}
                  className="hv-panel-item"
                  onClick={() => go(h)}
                  onPointerMove={() => setCurrent(i)}
                >
                  <span className="kpi-icon">
                    <Ico name={h.icon} sm />
                  </span>
                  <span className="grow">
                    <b className="truncate">{h.title}</b>
                    <small className="truncate">{h.detail}</small>
                  </span>
                  <Ico name="arrow" sm />
                </div>
              </div>
            ))}
          </div>
          <p className="hv-panel-note" role="status">
            {state === 'error'
              ? 'Recherche indisponible. Réessayez dans un instant.'
              : state === 'loading'
                ? 'Recherche en cours…'
                : state === 'done'
                  ? hits.length
                    ? 'Flèches pour choisir, Entrée pour ouvrir.'
                    : `Aucun bien ni lead pour « ${term} ».`
                  : 'Saisissez au moins deux caractères.'}
          </p>
        </div>
      </dialog>
    </>
  );
}
