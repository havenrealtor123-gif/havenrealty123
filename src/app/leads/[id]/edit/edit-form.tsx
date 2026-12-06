'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { Ico } from '../../../../lib/ui/icons';
import { updateLead, type LeadState } from '../../actions';
import { STAGES, TEMPERATURES } from '../../constants';
import type { AssigneeOption } from '../../../../lib/assignees';

const initial: LeadState = {};

export type LeadValues = {
  id: string;
  name: string;
  email: string;
  phone: string;
  stage: string;
  temperature: string;
  source: string;
  notes: string;
  budget: number;
  score: number;
  assigned_to: string | null;
};

export function LeadEditForm({ lead, assignees, currency }: { lead: LeadValues; assignees: AssigneeOption[]; currency: string }) {
  const [state, action, pending] = useActionState(updateLead, initial);

  return (
    <form action={action} className="stack">
      <input type="hidden" name="id" value={lead.id} />
      <div className="form-grid">
        <div className="form-field">
          <label htmlFor="le-name">Nom *</label>
          <input id="le-name" name="name" required defaultValue={lead.name} />
        </div>
        <div className="form-field">
          <label htmlFor="le-email">Email *</label>
          <input id="le-email" name="email" type="email" required defaultValue={lead.email} />
        </div>
        <div className="form-field">
          <label htmlFor="le-phone">Téléphone</label>
          <input id="le-phone" name="phone" type="tel" defaultValue={lead.phone} />
        </div>
        <div className="form-field">
          <label htmlFor="le-stage">Étape</label>
          <select id="le-stage" name="stage" defaultValue={lead.stage}>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="le-temperature">Température</label>
          <select id="le-temperature" name="temperature" defaultValue={lead.temperature}>
            {TEMPERATURES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="le-assigned">Assigné à</label>
          <select id="le-assigned" name="assigned_to" defaultValue={lead.assigned_to ?? ''}>
            <option value="">— Non assigné —</option>
            {assignees.map((a) => (
              <option key={a.user_id} value={a.user_id}>
                {a.email}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="le-source">Source</label>
          <input id="le-source" name="source" defaultValue={lead.source} placeholder="Site web, recommandation…" />
        </div>
        <div className="form-field">
          <label htmlFor="le-budget">Budget ({currency}, 0 si inconnu)</label>
          <input id="le-budget" name="budget" type="number" min={0} step={1000} defaultValue={lead.budget} />
        </div>
        <div className="form-field">
          <label htmlFor="le-score">Score IA (simulé)</label>
          <input id="le-score" name="score" type="number" min={0} max={100} defaultValue={lead.score} />
        </div>
        <div className="form-field full">
          <label htmlFor="le-notes">Notes</label>
          <textarea id="le-notes" name="notes" rows={4} defaultValue={lead.notes} />
        </div>
      </div>

      {state.error ? <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p> : null}

      <div className="inline">
        <button type="submit" className="btn primary" disabled={pending}>
          <Ico name="check" />
          {pending ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <Link className="btn" href={`/leads/${lead.id}`}>
          Annuler
        </Link>
      </div>
    </form>
  );
}
