'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { STAGES, TEMPERATURES } from './constants';

export type LeadState = { error?: string; message?: string };

type LeadFields = {
  name: string;
  email: string;
  phone: string;
  stage: string;
  temperature: string;
  source: string;
  notes: string;
  budget: number;
  score: number;
  assigned_to: string | null;
};

/** Read and validate the lead form fields shared by add and update. */
function parseLead(formData: FormData): { fields: LeadFields } | { error: string } {
  const name = String(formData.get('name') ?? '').trim();
  // The DB requires a lowercased, trimmed email, so normalise it here.
  const email = String(formData.get('email') ?? '')
    .trim()
    .toLowerCase();
  const phone = String(formData.get('phone') ?? '').trim();
  const stage = String(formData.get('stage') ?? 'Nouveau');
  const temperature = String(formData.get('temperature') ?? 'Tiède');
  const source = String(formData.get('source') ?? '').trim();
  const notes = String(formData.get('notes') ?? '').trim();
  const assignedRaw = String(formData.get('assigned_to') ?? '').trim();

  // budget (agent's currency) and AI score are optional; empty means 0.
  const budgetRaw = String(formData.get('budget') ?? '').trim();
  const scoreRaw = String(formData.get('score') ?? '').trim();
  const budget = budgetRaw === '' ? 0 : Number(budgetRaw);
  const score = scoreRaw === '' ? 0 : Number(scoreRaw);

  if (!name) return { error: 'Le nom est requis.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Email invalide.' };
  if (!STAGES.includes(stage)) return { error: 'Étape invalide.' };
  if (!TEMPERATURES.includes(temperature)) return { error: 'Température invalide.' };
  if (!Number.isFinite(budget) || budget < 0) return { error: 'Budget invalide.' };
  if (!Number.isInteger(score) || score < 0 || score > 100) return { error: 'Score invalide (0 à 100).' };

  // The form only offers members; the FK to auth.users guarantees a real user.
  return {
    fields: { name, email, phone, stage, temperature, source, notes, budget, score, assigned_to: assignedRaw === '' ? null : assignedRaw },
  };
}

export async function addLead(_prev: LeadState, formData: FormData): Promise<LeadState> {
  const parsed = parseLead(formData);
  if ('error' in parsed) return { error: parsed.error };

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
  const { error } = await supabase.from('leads').insert({ tenant_id: tenantId, ...parsed.fields });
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

  const parsed = parseLead(formData);
  if ('error' in parsed) return { error: parsed.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée, reconnecte-toi.' };

  // RLS scopes the update to the user's tenant.
  const { error } = await supabase.from('leads').update({ ...parsed.fields }).eq('id', id);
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
  // Works from both the list and a lead's detail page (whose record is now gone).
  redirect('/leads');
}

/** Move a lead to another pipeline stage. Bound directly to a <form action>;
 * RLS scopes the update to the user's tenant. */
export async function setLeadStage(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const stage = String(formData.get('stage') ?? '');
  if (!id || !STAGES.includes(stage)) return;

  const supabase = await createClient();
  await supabase.from('leads').update({ stage }).eq('id', id);
  revalidatePath('/pipeline');
  revalidatePath('/leads');
}
