'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Ico } from '../lib/ui/icons';

/**
 * The CRM's pop-up. Rendered only while open. A native modal <dialog> keeps the
 * focus inside, closes on Escape and sits above the whole page.
 */
export function Modal({ title, onClose, wide = false, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const opener = document.activeElement as HTMLElement | null;
    el.showModal();
    // Straight to the first field, except on touch screens where the keyboard would hide the form.
    const field = matchMedia('(hover: hover)').matches ? el.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea') : null;
    (field ?? el).focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      el.close();
      opener?.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className={`modal ${wide ? 'wide' : ''}`}
      aria-label={title}
      tabIndex={-1}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return; // a file picker inside also sends "cancel"
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget) return;
        const box = e.currentTarget.getBoundingClientRect();
        if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) onClose();
      }}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
          <Ico name="x" />
        </button>
      </div>
      {children}
    </dialog>
  );
}
