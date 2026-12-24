'use client';

import Form from 'next/form';
import Link from 'next/link';
import { FormProgress } from '../../components/form-controls';
import { Ico } from '../../lib/ui/icons';
import { INQUIRY_STATUSES, KINDS } from './constants';

/** Search and filters of the inquiries list, kept in the URL. */
export function InquiriesToolbar({ q, kind, status, filtered }: { q: string; kind: string; status: string; filtered: boolean }) {
  const submit = (e: { currentTarget: { form: HTMLFormElement | null } }) => e.currentTarget.form?.requestSubmit();
  return (
    <Form action="/inquiries" scroll={false} className="toolbar" key={[q, kind, status].join('|')}>
      <div className="search-box">
        <Ico name="search" sm />
        <input name="q" defaultValue={q} placeholder="Rechercher un message…" aria-label="Rechercher dans les messages" />
      </div>
      <select name="kind" defaultValue={kind} aria-label="Type" onChange={submit}>
        <option value="">Tous les types</option>
        {KINDS.map((k) => (
          <option key={k} value={k}>
            {k}
          </option>
        ))}
      </select>
      <select name="status" defaultValue={status} aria-label="Statut" onChange={submit}>
        <option value="">Tous les statuts</option>
        {INQUIRY_STATUSES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      {filtered ? (
        <Link scroll={false} className="btn ghost" href="/inquiries">
          <Ico name="x" />
          Effacer
        </Link>
      ) : null}
      <FormProgress />
    </Form>
  );
}
