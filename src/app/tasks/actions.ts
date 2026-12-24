'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { PRIORITIES } from './constants';

export type TaskState = { error?: string; message?: string };

type TaskFields = { title: string; due: string | null; priority: string; lead_id: string | null; assigned_to: string | null; done: boolean };

// Task statuses matching the prototype (À faire / En cours / Terminé).
// The DB stores a boolean `done`; "Terminé" maps to done=true, the rest to false.
const STATUSES = ['À faire', 'En cours', 'Terminé'];

/** Read and validate the task form fields shared by add and update. */
function parseTask(formData: FormData): { fields: TaskFields } | { error: string } {
  const title = String(formData.get('title') ?? '').trim();
  const dueRaw = String(formData.get('due') ?? '').trim();
  const priority = String(formData.get('priority') ?? 'Moyenne');
  const leadRaw = String(formData.get('lead_id') ?? '').trim();
  const assignedRaw = String(formData.get('assigned_to') ?? '').trim();
  const statusRaw = String(formData.get('status') ?? '').trim();

  if (!title) return { error: 'Le titre est requis.' };
  if (dueRaw !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(dueRaw)) return { error: 'Échéance invalide.' };
  if (!PRIORITIES.includes(priority)) return { error: 'Priorité invalide.' };
  if (statusRaw && !STATUSES.includes(statusRaw)) return { error: 'Statut invalide.' };

  // Status maps to `done` boolean: "Terminé" → true, everything else → false.
  const done = statusRaw === 'Terminé';

  return {
    fields: {
      title,
      due: dueRaw === '' ? null : dueRaw,
      priority,
      lead_id: leadRaw === '' ? null : leadRaw,
      assigned_to: assignedRaw === '' ? null : assignedRaw,
      done,
    },
  };
}

export async function addTask(_prev: TaskState, formData: FormData): Promise<TaskState> {
  const parsed = parseTask(formData);
  if ('error' in parsed) return { error: parsed.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée, reconnectez-vous.' };

  const { data: membership } = await supabase
    .from('tenant_members')
    .select('tenant_id')
    .limit(1)
    .maybeSingle();
  const tenantId = (membership as { tenant_id?: string } | null)?.tenant_id;
  if (!tenantId) return { error: 'Aucun espace associé à ce compte.' };

  // id defaults to gen_random_uuid() in the DB. If a lead is given, the
  // composite FK (tenant_id, lead_id) ensures it belongs to this tenant.
  const { error } = await supabase.from('tasks').insert({ tenant_id: tenantId, ...parsed.fields });
  if (error) return { error: error.message };

  revalidatePath('/tasks');
  return { message: 'Tâche ajoutée.' };
}

export async function updateTask(_prev: TaskState, formData: FormData): Promise<TaskState> {
  const id = String(formData.get('id') ?? '');
  if (!id) return { error: 'Identifiant manquant.' };

  const parsed = parseTask(formData);
  if ('error' in parsed) return { error: parsed.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée, reconnectez-vous.' };

  // RLS scopes the update to the user's tenant.
  const { data: updated, error } = await supabase.from('tasks').update({ ...parsed.fields }).eq('id', id).select('id').maybeSingle();
  if (error) return { error: error.message };
  if (!updated) return { error: 'Tâche introuvable ou accès refusé.' };

  revalidatePath('/tasks');
  redirect('/tasks');
}

/** Toggle a task's completion. Bound directly to a <form action>; RLS scopes
 * the update to the user's tenant and to editors/owners. */
export async function setTaskDone(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  if (!id) return;
  const done = String(formData.get('done') ?? '') === 'true';

  const supabase = await createClient();
  await supabase.from('tasks').update({ done }).eq('id', id);
  revalidatePath('/tasks');
  revalidatePath('/leads');
}

export async function deleteTask(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  if (!id) return;

  const supabase = await createClient();
  await supabase.from('tasks').delete().eq('id', id);
  revalidatePath('/tasks');
}
