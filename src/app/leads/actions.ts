'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';

export type LeadState = { error?: string; message?: string };

export async function addLead(_prev: LeadState, formData: FormData): Promise<LeadState> {
  const name = String(formData.get('name') ?? '').trim();
  // The DB requires a lowercased, trimmed email, so normalise it here.
  const email = String(formData.get('email') ?? '')
    .trim()
    .toLowerCase();
  const phone = String(formData.get('phone') ?? '').trim();

  if (!name) return { error: 'Le nom est requis.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Email invalide.' };

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée, reconnecte-toi.' };

  const { data: membership } = await supabase
    .from('tenant_members')
    .select('tenant_id')
    .limit(1)
    .maybeSingle();
  const tenantId = (membership as { tenant_id?: string } | null)?.tenant_id;
  if (!tenantId) return { error: 'Aucun espace associé à ce compte.' };

  // id defaults to gen_random_uuid() in the DB, so it is not set here.
  const { error } = await supabase.from('leads').insert({ tenant_id: tenantId, name, email, phone });
  if (error) {
    if (error.code === '23505') return { error: 'Un lead avec cet email existe déjà.' };
    return { error: error.message };
  }

  revalidatePath('/leads');
  return { message: 'Lead ajouté.' };
}

export async function updateLead(_prev: LeadState, formData: FormData): Promise<LeadState> {
  const id = String(formData.get('id') ?? '');
  if (!id) return { error: 'Identifiant manquant.' };

  const name = String(formData.get('name') ?? '').trim();
  const email = String(formData.get('email') ?? '')
    .trim()
    .toLowerCase();
  const phone = String(formData.get('phone') ?? '').trim();

  if (!name) return { error: 'Le nom est requis.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Email invalide.' };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée, reconnecte-toi.' };

  // RLS scopes the update to the user's tenant.
  const { error } = await supabase.from('leads').update({ name, email, phone }).eq('id', id);
  if (error) {
    if (error.code === '23505') return { error: 'Un lead avec cet email existe déjà.' };
    return { error: error.message };
  }

  revalidatePath('/leads');
  redirect('/leads');
}

export async function deleteLead(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  if (!id) return;

  const supabase = await createClient();
  await supabase.from('leads').delete().eq('id', id);
  revalidatePath('/leads');
}
