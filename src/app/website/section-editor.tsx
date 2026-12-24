'use client';

import { useState } from 'react';
import { SubmitButton } from '../../components/form-controls';
import { Ico } from '../../lib/ui/icons';
import { saveSections } from './actions';

type Item = { key: string; label: string };

/**
 * Lets the agent choose which home-page sections are shown and in what order.
 * Manages the ordered list client-side and submits it once as JSON to the
 * saveSections server action. Hidden sections stay in the list (unchecked) so
 * they can be re-enabled.
 */
export function SectionEditor({ all, current, canEdit }: { all: Item[]; current: string[]; canEdit: boolean }) {
  const labelOf = (key: string) => all.find((a) => a.key === key)?.label ?? key;
  const visible = current.length ? current.filter((k) => all.some((a) => a.key === k)) : all.map((a) => a.key);
  const hidden = all.map((a) => a.key).filter((k) => !visible.includes(k));

  const [rows, setRows] = useState<{ key: string; enabled: boolean }[]>([
    ...visible.map((key) => ({ key, enabled: true })),
    ...hidden.map((key) => ({ key, enabled: false })),
  ]);

  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    setRows(next);
  };
  const toggle = (i: number) => setRows(rows.map((r, k) => (k === i ? { ...r, enabled: !r.enabled } : r)));
  const enabledKeys = rows.filter((r) => r.enabled).map((r) => r.key);

  return (
    <form action={saveSections}>
      <input type="hidden" name="sections" value={JSON.stringify(enabledKeys)} />
      <div className="section-rows">
        {rows.map((r, i) => (
          <div className="list-row" key={r.key}>
            <label className="grow inline">
              <input type="checkbox" className="switch" checked={r.enabled} onChange={() => toggle(i)} disabled={!canEdit} />
              <span className={r.enabled ? undefined : 'muted'}>{labelOf(r.key)}</span>
            </label>
            <button type="button" className="icon-btn" onClick={() => move(i, -1)} disabled={!canEdit || i === 0} aria-label={`Monter ${labelOf(r.key)}`}>
              <span className="flip"><Ico name="down" sm /></span>
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => move(i, 1)}
              disabled={!canEdit || i === rows.length - 1}
              aria-label={`Descendre ${labelOf(r.key)}`}
            >
              <Ico name="down" sm />
            </button>
          </div>
        ))}
      </div>
      <div className="modal-actions">
        <SubmitButton icon="check" pendingLabel="Enregistrement…" disabled={!canEdit}>Enregistrer les sections</SubmitButton>
      </div>
    </form>
  );
}
