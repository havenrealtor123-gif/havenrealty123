'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { APPOINTMENT_TYPES } from './constants';

export type AppointmentState = { error?: string; message?: string };

type AppointmentFields = { title: string; starts_at: string; type: string; lead_id: string | null };

/** Read and validate the appointment form fields shared by add and update. */
function parseAppointment(formData: FormData): { fields: AppointmentFields } | { error: string } {
  const title = String(formData.get('title') ?? '').trim();
  // starts_at arrives as a UTC ISO string (the client converts the local
  // datetime-local value before submitting), e.g. 2026-12-20T13:30:00.000Z.
  const startsAt = String(formData.get('starts_at') ?? '').trim();
  const type = String(formData.get('type') ?? 'Visite');
  const leadRaw = String(formData.get('lead_id') ?? '').trim();

  if (!title) return { error: 'Le titre est requis.' };
  if (!startsAt) return { error: 'La date et l’heure sont requises.' };
  if (Number.isNaN(new Date(startsAt).getTime())) return { error: 'Date invalide.' };
  if (!APPOINTMENT_TYPES.includes(type)) return { error: 'Type invalide.' };

  return {
    fields: {
      title,
      starts_at: startsAt,
      type,
      lead_id: leadRaw === '' ? null : leadRaw,
    },
  };
}

export async function addAppointment(_prev: AppointmentState, formData: FormData): Promise<AppointmentState> {
  const parsed = parseAppointment(formData);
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

  // id defaults to gen_random_uuid(). If a lead is given, the composite FK
  // (tenant_id, lead_id) ensures it belongs to this tenant.
  const { error } = await supabase.from('appointments').insert({ tenant_id: tenantId, ...parsed.fields });
  if (error) return { error: error.message };

  revalidatePath('/appointments');
  return { message: 'Rendez-vous ajouté.' };
}

export async function updateAppointment(_prev: AppointmentState, formData: FormData): Promise<AppointmentState> {
  const id = String(formData.get('id') ?? '');
  if (!id) return { error: 'Identifiant manquant.' };

  const parsed = parseAppointment(formData);
  if ('error' in parsed) return { error: parsed.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée, reconnectez-vous.' };

  // RLS scopes the update to the user's tenant.
  const { data: updated, error } = await supabase.from('appointments').update({ ...parsed.fields }).eq('id', id).select('id').maybeSingle();
  if (error) return { error: error.message };
  if (!updated) return { error: 'Rendez-vous introuvable ou accès refusé.' };

  revalidatePath('/appointments');
  redirect('/appointments');
}

/** Toggle whether an appointment has taken place. Bound directly to a <form
 * action>; RLS scopes the update to the user's tenant and to editors/owners. */
export async function setAppointmentDone(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  if (!id) return;
  const done = String(formData.get('done') ?? '') === 'true';

  const supabase = await createClient();
  await supabase.from('appointments').update({ done }).eq('id', id);
  revalidatePath('/appointments');
  revalidatePath(`/appointments/${id}/edit`);
}

export async function deleteAppointment(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  if (!id) return;

  const supabase = await createClient();
  await supabase.from('appointments').delete().eq('id', id);
  revalidatePath('/appointments');
  redirect('/appointments');
}
