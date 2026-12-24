'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '../../lib/supabase/server';

export type MemberState = { error?: string; message?: string };

export async function addMember(_prev: MemberState, formData: FormData): Promise<MemberState> {
  const tenantId = String(formData.get('tenantId') ?? '');
  const email = String(formData.get('email') ?? '').trim();
  const role = String(formData.get('role') ?? '');

  if (!tenantId) return { error: 'Espace manquant.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Email invalide.' };
  if (role !== 'editor' && role !== 'viewer') return { error: 'Rôle invalide.' };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée, reconnectez-vous.' };

  // haven_add_member is owner-gated and resolves the invitee in auth.users.
  const { error } = await supabase.rpc('haven_add_member', {
    target: tenantId,
    invitee_email: email,
    member_role: role,
  });
  if (error) {
    if (error.code === 'P0002') return { error: 'Aucun utilisateur Haven avec cet email.' };
    if (error.code === '42501') return { error: 'Réservé au propriétaire de l’espace.' };
    return { error: error.message };
  }

  revalidatePath('/account');
  return { message: 'Collaborateur ajouté.' };
}

export async function setMemberRole(formData: FormData): Promise<void> {
  const tenantId = String(formData.get('tenantId') ?? '');
  const member = String(formData.get('member') ?? '');
  const role = String(formData.get('role') ?? '');
  if (!tenantId || !member) return;
  if (role !== 'editor' && role !== 'viewer') return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase.rpc('haven_set_member_role', { target: tenantId, member, member_role: role });
  revalidatePath('/account');
}

export async function removeMember(formData: FormData): Promise<void> {
  const tenantId = String(formData.get('tenantId') ?? '');
  const member = String(formData.get('member') ?? '');
  if (!tenantId || !member) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase.rpc('haven_remove_member', { target: tenantId, member });
  revalidatePath('/account');
}
