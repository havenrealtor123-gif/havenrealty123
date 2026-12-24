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
  if (!user) return { error: 'Session expirée, reconnectez-vous.' };

  const { data: membership } = await supabase
    .from('tenant_members')
    .select('tenant_id')
    .limit(1)
    .maybeSingle();
  const tenantId = (membership as { tenant_id?: string } | null)?.tenant_id;
  if (!tenantId) return { error: 'Aucun espace associé à ce compte.' };

  // id defaults to gen_random_uuid() in the DB, so it is not set here.
  // created_at lives in details (no dedicated column) so the detail page can show
  // "Prospect depuis le …" for leads created from now on.
  const { error } = await supabase
    .from('leads')
    .insert({ tenant_id: tenantId, ...parsed.fields, details: { created_at: new Date().toISOString() } });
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
  if (!user) return { error: 'Session expirée, reconnectez-vous.' };

  // RLS scopes the update to the user's tenant.
  const { data: updated, error } = await supabase.from('leads').update({ ...parsed.fields }).eq('id', id).select('id').maybeSingle();
  if (error) {
    if (error.code === '23505') return { error: 'Un lead avec cet email existe déjà.' };
    return { error: error.message };
  }
  if (!updated) return { error: 'Lead introuvable ou accès refusé.' };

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

// ---------------------------------------------------------------------------
// Lead detail page: inline edit + activity journal.
//
// The prototype's lead detail (public/assets/js/app.js `leadDetail`) keeps a
// per-lead message journal, a favorites list, a notes list and a history
// timeline. The real `leads` table has none of these columns, so — to stay
// migration-free and match the schema the app already ships — they live in the
// existing `leads.details` JSONB. Each helper reads the current details, merges
// its change, and appends a history entry, then revalidates the detail page.
// ---------------------------------------------------------------------------

type LeadNote = { text: string; date: string };
type LeadMessage = { subject: string; body: string; date: string; direction: 'sortant' | 'entrant' };
type HistoryEntry = { text: string; at: string };
type LeadDetails = {
  notes?: LeadNote[];
  messages?: LeadMessage[];
  favorites?: string[];
  history?: HistoryEntry[];
  created_at?: string;
  [k: string]: unknown;
};

/** Read a lead's `details` JSONB, apply `mutate`, and always append `history`. */
async function patchDetails(
  id: string,
  history: string,
  mutate: (d: LeadDetails) => LeadDetails = (d) => d,
): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return 'Session expirée, reconnectez-vous.';

  const { data, error: readError } = await supabase.from('leads').select('details').eq('id', id).maybeSingle();
  if (readError) return readError.message;
  if (!data) return 'Lead introuvable ou accès refusé.';
  const current = ((data as { details?: LeadDetails } | null)?.details ?? {}) as LeadDetails;
  const next = mutate({ ...current });
  const entries = Array.isArray(next.history) ? next.history : [];
  next.history = [...entries, { text: history, at: new Date().toISOString() }];

  const { data: updated, error } = await supabase.from('leads').update({ details: next }).eq('id', id).select('id').maybeSingle();
  return error ? error.message : updated ? null : 'Lead introuvable ou accès refusé.';
}

/** "Modifier" popup on the lead detail page. Like updateLead, but it revalidates
 * the detail page and returns state instead of redirecting, so the popup can
 * close in place. */
export async function updateLeadInline(_prev: LeadState, formData: FormData): Promise<LeadState> {
  const id = String(formData.get('id') ?? '');
  if (!id) return { error: 'Identifiant manquant.' };

  const parsed = parseLead(formData);
  if ('error' in parsed) return { error: parsed.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée, reconnectez-vous.' };

  const { data: updated, error } = await supabase.from('leads').update({ ...parsed.fields }).eq('id', id).select('id').maybeSingle();
  if (error) {
    if (error.code === '23505') return { error: 'Un lead avec cet email existe déjà.' };
    return { error: error.message };
  }
  if (!updated) return { error: 'Lead introuvable ou accès refusé.' };

  revalidatePath('/leads');
  revalidatePath(`/leads/${id}`);
  revalidatePath('/pipeline');
  return { message: 'Prospect mis à jour.' };
}

/** "Température" selector in "Suivi commercial". Mirrors setLeadStage. */
export async function setLeadTemp(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const temperature = String(formData.get('temperature') ?? '');
  if (!id || !TEMPERATURES.includes(temperature)) return;

  const supabase = await createClient();
  await supabase.from('leads').update({ temperature }).eq('id', id);
  await patchDetails(id, `Température : ${temperature}`);
  revalidatePath(`/leads/${id}`);
  revalidatePath('/leads');
}

/** "Étape" selector in "Suivi commercial": same stages as the edit popup, and
 * logs the move to the history timeline. */
export async function setLeadStageDetail(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const stage = String(formData.get('stage') ?? '');
  if (!id || !STAGES.includes(stage)) return;

  const supabase = await createClient();
  await supabase.from('leads').update({ stage }).eq('id', id);
  await patchDetails(id, `Étape : ${stage}`);
  revalidatePath(`/leads/${id}`);
  revalidatePath('/pipeline');
  revalidatePath('/leads');
}

/** "Ajouter" a note: appends a note object to `details.notes[]`, matching the
 * prototype's `l.notes` array of `{text, date}`. */
export async function addLeadNote(_prev: LeadState, formData: FormData): Promise<LeadState> {
  const id = String(formData.get('id') ?? '');
  const text = String(formData.get('text') ?? '').trim();
  if (!id) return { error: 'Identifiant manquant.' };
  if (!text) return { error: 'La note est requise.' };

  const note: LeadNote = { text, date: new Date().toISOString() };
  const error = await patchDetails(id, 'Note ajoutée', (d) => ({
    ...d,
    notes: [...(Array.isArray(d.notes) ? d.notes : []), note],
  }));
  if (error) return { error };
  revalidatePath(`/leads/${id}`);
  return { message: 'Note ajoutée.' };
}

/** "Journaliser un appel": records the call outcome in the history, and if the
 * agent typed a report ("compte rendu"), appends it to `details.notes[]` — the
 * same behaviour as the prototype's `call-form` handler. */
export async function logLeadCall(_prev: LeadState, formData: FormData): Promise<LeadState> {
  const id = String(formData.get('id') ?? '');
  const result = String(formData.get('result') ?? '').trim();
  const text = String(formData.get('text') ?? '').trim();
  if (!id) return { error: 'Identifiant manquant.' };

  const historyLabel = `Appel : ${result}`;

  // Like the prototype: if a report was typed, add it to notes.
  const mutate = text
    ? (d: LeadDetails): LeadDetails => ({
        ...d,
        notes: [...(Array.isArray(d.notes) ? d.notes : []), { text: `Appel · ${text}`, date: new Date().toISOString() }],
      })
    : undefined;

  const error = await patchDetails(id, historyLabel, mutate);
  if (error) return { error };
  revalidatePath(`/leads/${id}`);
  return { message: 'Appel journalisé.' };
}

/** "Nouveau message" / "Rédiger": stores a message in the lead's journal
 * (local, not actually sent — like the prototype). */
export async function addLeadMessage(_prev: LeadState, formData: FormData): Promise<LeadState> {
  const id = String(formData.get('id') ?? '');
  const subject = String(formData.get('subject') ?? '').trim();
  const body = String(formData.get('body') ?? '').trim();
  if (!id) return { error: 'Identifiant manquant.' };
  if (!subject) return { error: 'L’objet est requis.' };
  if (!body) return { error: 'Le message est requis.' };

  const message: LeadMessage = { subject, body, date: new Date().toISOString(), direction: 'sortant' };
  const error = await patchDetails(id, `Message envoyé : ${subject}`, (d) => ({
    ...d,
    messages: [...(Array.isArray(d.messages) ? d.messages : []), message],
  }));
  if (error) return { error };
  revalidatePath(`/leads/${id}`);
  return { message: 'Message enregistré.' };
}

/** "Gérer" the lead's favorite properties: replaces the favorites list. */
export async function setLeadFavorites(_prev: LeadState, formData: FormData): Promise<LeadState> {
  const id = String(formData.get('id') ?? '');
  if (!id) return { error: 'Identifiant manquant.' };
  const favorites = [...new Set(formData.getAll('favorite').map((v) => String(v)))];
  if (favorites.length) {
    const supabase = await createClient();
    const { data, error: lookupError } = await supabase.from('properties').select('id').in('id', favorites);
    if (lookupError || data?.length !== favorites.length) return { error: 'Un bien favori est introuvable dans cet espace.' };
  }

  const error = await patchDetails(id, 'Propriétés favorites mises à jour', (d) => ({ ...d, favorites }));
  if (error) return { error };
  revalidatePath(`/leads/${id}`);
  return { message: 'Favoris mis à jour.' };
}
