'use client';

import Form from 'next/form';
import Link from 'next/link';
import { FormProgress } from '../../components/form-controls';
import { Ico } from '../../lib/ui/icons';
import { STAGES, TEMPERATURES } from './constants';
import type { AssigneeOption } from '../../lib/assignees';

/**
 * Leads filter toolbar, reproducing the prototype's behaviour: filters apply on
 * selection (no "Filtrer" button), and a single "Effacer" link resets everything.
 * Order matches the prototype (recherche, Température, Étape); the agent filter is
 * a real-only extra for multi-agent spaces. Plain method="get", so each change is
 * an ordinary navigation the server page re-renders.
 */
export function LeadsToolbar({
  q,
  temp,
  stage,
  assignee,
  assignees,
  currentUserId,
}: {
  q: string;
  temp: string;
  stage: string;
  assignee: string;
  assignees: AssigneeOption[];
  currentUserId: string;
}) {
  const submit = (e: { currentTarget: { form: HTMLFormElement | null } }) => e.currentTarget.form?.requestSubmit();

  return (
    <Form action="/leads" scroll={false} className="toolbar" key={[q, temp, stage, assignee].join('|')}>
      <div className="search-box">
        <Ico name="search" sm />
        <input
          name="q"
          defaultValue={q}
          placeholder="Nom, email, téléphone…"
          aria-label="Rechercher un prospect"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          onBlur={(e) => {
            if (e.currentTarget.value !== q) e.currentTarget.form?.requestSubmit();
          }}
        />
      </div>
      <select name="temp" defaultValue={temp} aria-label="Température" onChange={submit}>
        <option value="">Toutes les températures</option>
        {TEMPERATURES.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
      <select name="stage" defaultValue={stage} aria-label="Étape" onChange={submit}>
        <option value="">Toutes les étapes</option>
        {STAGES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      <select name="assignee" defaultValue={assignee} aria-label="Agent assigné" onChange={submit}>
        <option value="">Tous les agents</option>
        <option value="me">Assigné à moi</option>
        <option value="none">Non assigné</option>
        {assignees
          .filter((a) => a.user_id !== currentUserId)
          .map((a) => (
            <option key={a.user_id} value={a.user_id}>
              {a.email}
            </option>
          ))}
      </select>
      {q || temp || stage || assignee ? (
        <Link scroll={false} className="btn ghost" href="/leads">
          <Ico name="x" />
          Effacer
        </Link>
      ) : null}
      <FormProgress />
    </Form>
  );
}
