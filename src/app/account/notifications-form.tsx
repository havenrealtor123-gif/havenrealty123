'use client';

import { useActionState } from 'react';
import { savePreferences, type ProfileState } from './profile-actions';

const initial: ProfileState = {};

export type NotifValues = {
  notif_leads: boolean;
  notif_events: boolean;
  notif_tasks: boolean;
  notif_digest: boolean;
  accent: string;
  theme: string;
};

const LABELS: Record<string, string> = {
  notif_leads: 'Nouveaux prospects',
  notif_events: 'Rappels de rendez-vous',
  notif_tasks: 'Rappels de tâches',
  notif_digest: 'Résumé hebdomadaire',
};

export function NotificationsForm({ values }: { values: NotifValues }) {
  const [state, action] = useActionState(savePreferences, initial);

  return (
    <form action={action}>
      <input type="hidden" name="accent" value={values.accent} />
      <input type="hidden" name="theme" value={values.theme} />
      {Object.entries(LABELS).map(([key, label]) => (
        <div className="list-row" key={key}>
          <span className="grow">{label}</span>
          <input
            type="checkbox"
            className="switch"
            name={key}
            defaultChecked={values[key as keyof NotifValues] as boolean}
            aria-label={label}
            onChange={(e) => e.currentTarget.form?.requestSubmit()}
          />
        </div>
      ))}
      {state.error && <p className="small" style={{ color: '#c0262d', margin: '8px 0 0' }}>{state.error}</p>}
    </form>
  );
}
