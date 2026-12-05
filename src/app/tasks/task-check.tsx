'use client';

import { setTaskDone } from './actions';

/** Checkbox that toggles a task's done state via the server action on change,
 * matching the prototype's `.check` checkbox (no separate button needed). */
export function TaskCheck({ id, done, label }: { id: string; done: boolean; label: string }) {
  return (
    <form action={setTaskDone}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="done" value={String(!done)} />
      <input
        type="checkbox"
        className="check"
        defaultChecked={done}
        aria-label={label}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
      />
    </form>
  );
}
