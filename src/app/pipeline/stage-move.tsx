'use client';

import { setLeadStage } from '../leads/actions';
import { STAGES } from '../leads/constants';

/** Stage selector on a kanban card: submits the change on selection. */
export function StageMove({ id, stage, name }: { id: string; stage: string; name: string }) {
  return (
    <form action={setLeadStage}>
      <input type="hidden" name="id" value={id} />
      <select
        name="stage"
        defaultValue={stage}
        aria-label={`Déplacer ${name}`}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
      >
        {STAGES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
    </form>
  );
}
