'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Ico } from '../../lib/ui/icons';
import { addLead, type LeadState } from './actions';
import { STAGES, TEMPERATURES, SOURCES } from './constants';

const initial: LeadState = {};

/**
 * "Nouveau lead" → "Nouveau prospect" popup, reproducing the prototype's
 * `leadModal`: Nom, Téléphone, Email, Budget, Source, Étape, Température, Score IA.
 * The Budget label shows the agent's currency (USD in the US, EUR in the euro
 * zone, …). Submits through the shared `addLead` server action and closes on a
 * fresh success.
 */
export function NewLeadModal({ currency }: { currency: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(addLead, initial);
  const router = useRouter();
  const handled = useRef<LeadState>(initial);

  const openModal = () => {
    handled.current = state;
    setOpen(true);
  };
  const closeModal = () => setOpen(false);

  useEffect(() => {
    if (open && state !== handled.current && state.message) {
      handled.current = state;
      setOpen(false);
      router.refresh();
    }
  }, [open, state, router]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <>
      <button type="button" className="btn primary" onClick={openModal}>
        <Ico name="plus" />
        Nouveau lead
      </button>

      {open ? (
        <div
          className="modal-back"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <section className="modal" role="dialog" aria-modal="true" aria-label="Nouveau prospect">
            <div className="modal-head">
              <h2>Nouveau prospect</h2>
              <button type="button" className="icon-btn" onClick={closeModal} aria-label="Fermer">
                <Ico name="x" />
              </button>
            </div>
            <form action={action}>
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="nl-name">Nom complet *</label>
                  <input id="nl-name" name="name" required />
                </div>
                <div className="form-field">
                  <label htmlFor="nl-phone">Téléphone</label>
                  <input id="nl-phone" name="phone" type="tel" />
                </div>
                <div className="form-field">
                  <label htmlFor="nl-email">Email *</label>
                  <input id="nl-email" name="email" type="email" required />
                </div>
                <div className="form-field">
                  <label htmlFor="nl-budget">Budget ({currency}, 0 si inconnu)</label>
                  <input id="nl-budget" name="budget" type="number" min={0} step={1000} defaultValue={0} required />
                </div>
                <div className="form-field">
                  <label htmlFor="nl-source">Source</label>
                  <select id="nl-source" name="source" defaultValue="Site web">
                    {SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="nl-stage">Étape</label>
                  <select id="nl-stage" name="stage" defaultValue="Nouveau">
                    {STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="nl-temp">Température</label>
                  <select id="nl-temp" name="temperature" defaultValue="Tiède">
                    {TEMPERATURES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="nl-score">Score IA (simulé)</label>
                  <input id="nl-score" name="score" type="number" min={0} max={100} defaultValue={60} required />
                </div>
              </div>

              {state.error ? <p style={{ color: '#c0262d', margin: '10px 0 0' }}>{state.error}</p> : null}

              <div className="modal-actions">
                <button type="button" className="btn" onClick={closeModal}>
                  Annuler
                </button>
                <button type="submit" className="btn primary" disabled={pending}>
                  {pending ? 'Création…' : 'Créer le prospect'}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}
