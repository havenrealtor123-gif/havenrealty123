'use client';

import { useOptimistic, useTransition } from 'react';
import { setTaskDone } from './actions';

/** Checkbox that saves a task's done state. Ticked at once; it goes back by
 * itself when the server refuses the change. */
export function TaskCheck({ id, done, label }: { id: string; done: boolean; label: string }) {
  const [shown, setShown] = useOptimistic(done);
  const [pending, start] = useTransition();
  return (
    <input
      type="checkbox"
      className="check"
      checked={shown}
      aria-label={label}
      aria-busy={pending}
      onChange={(e) => {
        const next = e.target.checked;
        const data = new FormData();
        data.set('id', id);
        data.set('done', String(next));
        start(async () => {
          setShown(next);
          await setTaskDone(data);
        });
      }}
    />
  );
}
