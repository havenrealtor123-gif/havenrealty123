'use client';

import { useActionState } from 'react';
import { Ico } from '../../lib/ui/icons';
import { addLead, type LeadState } from './actions';
import { STAGES, TEMPERATURES } from './constants';
import type { AssigneeOption } from '../../lib/assignees';

const initial: LeadState = {};

export function LeadForm({ assignees }: { assignees: AssigneeOption[] }) {
  const [state, action, pending] = useActionState(addLead, initial);

  return (
    <form action={action} className="stack">
      <div className="form-grid">
        <div className="form-field">
          <label htmlFor="lf-name">Nom *</label>
          <input id="lf-name" name="name" required />
        </div>
        <div className="form-field">
          <label htmlFor="lf-email">Email *</label>
          <input id="lf-email" name="email" type="email" required />
        </div>
        <div className="form-field">
          <label htmlFor="lf-phone">Téléphone</label>
          <input id="lf-phone" name="phone" type="tel" />
        </div>
        <div className="form-field">
          <label htmlFor="lf-stage">Étape</label>
          <select id="lf-stage" name="stage" defaultValue="Nouveau">
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="lf-temperature">Température</label>
          <select id="lf-temperature" name="temperature" defaultValue="Tiède">
            {TEMPERATURES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="lf-assigned">Assigné à</label>
          <select id="lf-assigned" name="assigned_to" defaultValue="">
            <option value="">— Non assigné —</option>
            {assignees.map((a) => (
              <option key={a.user_id} value={a.user_id}>
                {a.email}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="lf-source">Source</label>
          <input id="lf-source" name="source" placeholder="Site web, recommandation…" />
        </div>
        <div className="form-field full">
          <label htmlFor="lf-notes">Notes</label>
          <textarea id="lf-notes" name="notes" rows={4} />
        </div>
      </div>

      {state.error ? <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p> : null}
      {state.message ? <p style={{ color: '#1a7f37', margin: 0 }}>{state.message}</p> : null}

      <div>
        <button type="submit" className="btn primary" disabled={pending}>
          <Ico name="check" />
          {pending ? 'Ajout…' : 'Créer le lead'}
        </button>
      </div>
    </form>
  );
}
