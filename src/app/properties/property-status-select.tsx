'use client';

import { setPropertyStatus } from './actions';
import { STATUSES } from './constants';

/** "Statut commercial" selector on the property detail page: submits the change
 * on selection, like the prototype's `data-prop-status` select. */
export function PropertyStatusSelect({ id, status }: { id: string; status: string }) {
  return (
    <form action={setPropertyStatus}>
      <input type="hidden" name="id" value={id} />
      <select
        id="prop-status"
        name="status"
        defaultValue={status}
        aria-label="Statut commercial"
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
    </form>
  );
}
