'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import Link from 'next/link';
import { signout } from '../app/auth/actions';
import { Ico } from '../lib/ui/icons';
import { dateFmt, relativeTime } from '../lib/ui/format';
import { Avatar } from '../lib/ui/primitives';

/** Open state of a header panel: closes on Escape, on an outside click and when the focus leaves. */
function usePanel(): { open: boolean; setOpen: (open: boolean) => void; root: RefObject<HTMLDivElement | null> } {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      root.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return { open, setOpen, root };
}

type Feed = {
  tasks: { id: string; title: string; due: string }[];
  inquiries: { id: string; kind: string; message: string; created_at: string }[];
  total: number;
};

export function NotificationsMenu() {
  const { open, setOpen, root } = usePanel();
  const [feed, setFeed] = useState<Feed | null>(null);
  const [failed, setFailed] = useState(false);

  // Read when the page loads (for the dot), then again each time the panel opens.
  useEffect(() => {
    const abort = new AbortController();
    fetch('/api/crm/notifications', { signal: abort.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        setFeed((await r.json()) as Feed);
        setFailed(false);
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [open]);

  const total = feed?.total ?? 0;
  return (
    <div className="hv-menu" ref={root}>
      <button
        type="button"
        className={`icon-btn round ${total ? 'has-news' : ''}`}
        aria-expanded={open}
        aria-label={total ? `Notifications, ${total} à traiter` : 'Notifications'}
        title="Notifications"
        onClick={() => setOpen(!open)}
      >
        <Ico name="bell" />
        {total ? <span className="dot" /> : null}
      </button>
      {open ? (
        <div className="hv-panel wide" role="region" aria-label="Notifications">
          <div className="hv-panel-head">
            <strong>Notifications</strong>
            {total ? <span className="count">{total}</span> : null}
          </div>
          {failed ? (
            <p className="hv-panel-note" role="alert">
              Notifications indisponibles. Réessayez dans un instant.
            </p>
          ) : !feed ? (
            <div className="hv-panel-note" role="status" aria-label="Chargement">
              <span className="skeleton line" />
              <span className="skeleton line short" />
            </div>
          ) : total === 0 ? (
            <p className="hv-panel-note">Tout est à jour. Aucune tâche en retard, aucune demande à traiter.</p>
          ) : (
            <>
              {feed.tasks.length ? <div className="hv-panel-label">Tâches en retard</div> : null}
              {feed.tasks.map((t) => (
                <Link className="hv-panel-item" href={`/tasks/${t.id}/edit`} key={t.id} onClick={() => setOpen(false)}>
                  <span className="kpi-icon red">
                    <Ico name="clock" sm />
                  </span>
                  <span className="grow">
                    <b className="truncate">{t.title}</b>
                    <small>Prévue le {dateFmt(t.due)}</small>
                  </span>
                </Link>
              ))}
              {feed.inquiries.length ? <div className="hv-panel-label">Nouvelles demandes</div> : null}
              {feed.inquiries.map((q) => (
                <Link className="hv-panel-item" href={`/inquiries/${q.id}/edit`} key={q.id} onClick={() => setOpen(false)}>
                  <span className="kpi-icon gold">
                    <Ico name="mail" sm />
                  </span>
                  <span className="grow">
                    <b className="truncate">{q.message}</b>
                    <small>
                      {q.kind} · {relativeTime(q.created_at)}
                    </small>
                  </span>
                </Link>
              ))}
              <div className="hv-panel-foot">
                <Link href="/tasks?status=open" onClick={() => setOpen(false)}>
                  Toutes les tâches
                </Link>
                <Link href="/inquiries" onClick={() => setOpen(false)}>
                  Toutes les demandes
                </Link>
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function ProfileMenu({ name, company }: { name: string; company: string }) {
  const { open, setOpen, root } = usePanel();
  const close = () => setOpen(false);
  return (
    <div className="hv-menu" ref={root}>
      <button type="button" className="hv-profile" aria-expanded={open} aria-label={`Mon compte, ${name}`} onClick={() => setOpen(!open)}>
        <Avatar name={name} />
        <span className="hv-profile-text">
          <b className="truncate">{name}</b>
          <small className="truncate">{company}</small>
        </span>
        <Ico name="down" sm />
      </button>
      {open ? (
        <div className="hv-panel" role="region" aria-label="Mon compte">
          <Link className="hv-panel-item" href="/profile" onClick={close}>
            <Ico name="user" /> Mon profil
          </Link>
          <Link className="hv-panel-item" href="/account" onClick={close}>
            <Ico name="settings" /> Paramètres
          </Link>
          <form action={signout}>
            <button type="submit" className="hv-panel-item danger">
              <Ico name="logout" /> Se déconnecter
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
