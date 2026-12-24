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
  const [state, action, pending] = useActionState(savePreferences, initial);

  return (
    <form action={action}>
      <input type="hidden" name="preferencesKind" value="notifications" />
      {Object.entries(LABELS).map(([key, label]) => (
        <label className="list-row" key={key}>
          <span className="grow">{label}</span>
          <input
            type="checkbox"
            className="switch"
            name={key}
            defaultChecked={values[key as keyof NotifValues] as boolean}
            onChange={(e) => e.currentTarget.form?.requestSubmit()}
          />
        </label>
      ))}
      {state.error ? <p className="form-msg error" role="alert">{state.error}</p> : null}
      <p className={`auto-note ${pending ? 'on' : state.message ? 'on saved' : ''}`} role="status">
        {pending ? 'Enregistrement…' : state.message ? 'Enregistré' : ''}
      </p>
    </form>
  );
}
