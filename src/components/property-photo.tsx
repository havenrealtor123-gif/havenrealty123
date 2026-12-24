import { ViewTransition, type ReactNode } from 'react';

/** Visual of a listing: the same `id` in the list and on its page glides from one to the other. */
export function PropertyPhoto({ id, children }: { id: string; children: ReactNode }) {
  return (
    <ViewTransition name={`bien-${id.replace(/[^\w-]/g, '_')}`} share="hv-photo" default="none">
      {children}
    </ViewTransition>
  );
}
