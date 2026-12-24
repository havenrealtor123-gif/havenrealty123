'use client';

import Form from 'next/form';
import Link from 'next/link';
import { FormProgress } from '../../components/form-controls';
import { Ico } from '../../lib/ui/icons';
import type { AssigneeOption } from '../../lib/assignees';

/** Search, filters and status segment of the tasks list, kept in the URL. */
export function TasksToolbar({ q, due, assignee, status, filtered, assignees, userId, links }: {
  q: string; due: string; assignee: string; status: string; filtered: boolean;
  assignees: AssigneeOption[]; userId: string; links: { label: string; status: string; href: string }[];
}) {
  const submit = (e: { currentTarget: { form: HTMLFormElement | null } }) => e.currentTarget.form?.requestSubmit();
  return (
    <Form action="/tasks" scroll={false} className="toolbar" key={[q, due, assignee, status].join('|')}>
      <input type="hidden" name="status" value={status} />
      <div className="search-box">
        <Ico name="search" sm />
        <input name="q" defaultValue={q} placeholder="Rechercher une tâche…" aria-label="Rechercher une tâche" />
      </div>
      <select name="due" defaultValue={due} aria-label="Échéance" onChange={submit}>
        <option value="">Toutes les échéances</option>
        <option value="overdue">En retard</option>
        <option value="upcoming">À venir</option>
        <option value="none">Sans échéance</option>
      </select>
      <select name="assignee" defaultValue={assignee} aria-label="Agent assigné" onChange={submit}>
        <option value="">Tous les agents</option>
        <option value="me">Assigné à moi</option>
        <option value="none">Non assigné</option>
        {assignees
          .filter((a) => a.user_id !== userId)
          .map((a) => (
            <option key={a.user_id} value={a.user_id}>
              {a.email}
            </option>
          ))}
      </select>
      {filtered ? (
        <Link scroll={false} className="btn ghost" href="/tasks">
          <Ico name="x" />
          Effacer
        </Link>
      ) : null}
      <div className="seg">
        {links.map((l) => (
          <Link scroll={false} className={`btn ${l.status === status ? 'active' : ''}`} aria-current={l.status === status ? 'true' : undefined} href={l.href} key={l.label}>
            {l.label}
          </Link>
        ))}
      </div>
      <FormProgress />
    </Form>
  );
}
