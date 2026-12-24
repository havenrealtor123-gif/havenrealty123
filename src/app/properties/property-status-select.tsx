'use client';

import { AutoSelect } from '../../components/form-controls';
import { setPropertyStatus } from './actions';
import { STATUSES } from './constants';

/** "Statut commercial" of a listing, saved on selection. */
export function PropertyStatusSelect({ id, status }: { id: string; status: string }) {
  return <AutoSelect action={setPropertyStatus} fields={{ id }} name="status" value={status} options={STATUSES} label="Statut commercial" htmlId="prop-status" />;
}
