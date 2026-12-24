'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { KINDS, INQUIRY_STATUSES } from './constants';

export type InquiryState = { error?: string; message?: string };

type InquiryFields = { lead_id: string; property_id: string | null; kind: string; message: string };

/** Read and validate the inquiry form fields shared by add and update. */
function parseInquiry(formData: FormData): { fields: InquiryFields } | { error: string } {
  const lead_id = String(formData.get('lead_id') ?? '').trim();
  const propertyRaw = String(formData.get('property_id') ?? '').trim();
  const kind = String(formData.get('kind') ?? '');
  const message = String(formData.get('message') ?? '').trim();

  if (!lead_id) return { error: 'Sélectionnez un lead.' };
  if (!KINDS.includes(kind)) return { error: 'Type de demande invalide.' };
  if (message.length < 1 || message.length > 2000) return { error: 'Le message doit faire entre 1 et 2000 caractères.' };

  return {
    fields: {
      lead_id,
      property_id: propertyRaw === '' ? null : propertyRaw,
      kind,
      message,
    },
  };
}

export async function addInquiry(_prev: InquiryState, formData: FormData): Promise<InquiryState> {
  const parsed = parseInquiry(formData);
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

  // id and created_at default in the DB. Composite FKs keep lead_id and
  // property_id within this tenant.
  const { error } = await supabase.from('inquiries').insert({ tenant_id: tenantId, ...parsed.fields });
  if (error) return { error: error.message };

  revalidatePath('/inquiries');
  return { message: 'Demande ajoutée.' };
}

export async function updateInquiry(_prev: InquiryState, formData: FormData): Promise<InquiryState> {
  const id = String(formData.get('id') ?? '');
  if (!id) return { error: 'Identifiant manquant.' };

  const parsed = parseInquiry(formData);
  if ('error' in parsed) return { error: parsed.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée, reconnectez-vous.' };

  // RLS scopes the update to the user's tenant.
  const { data: updated, error } = await supabase.from('inquiries').update({ ...parsed.fields }).eq('id', id).select('id').maybeSingle();
  if (error) return { error: error.message };
  if (!updated) return { error: 'Demande introuvable ou accès refusé.' };

  revalidatePath('/inquiries');
  redirect('/inquiries');
}

/**
 * Update only the triage status of an inquiry. Bound directly to a <form action>
 * in the list. RLS scopes the update to the user's tenant and to editors/owners.
 */
export async function setInquiryStatus(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '');
  if (!id || !INQUIRY_STATUSES.includes(status)) return;

  const supabase = await createClient();
  await supabase.from('inquiries').update({ status }).eq('id', id);
  revalidatePath('/inquiries');
}

export async function deleteInquiry(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  if (!id) return;

  const supabase = await createClient();
  await supabase.from('inquiries').delete().eq('id', id);
  revalidatePath('/inquiries');
}
