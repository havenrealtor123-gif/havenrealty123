'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '../../lib/supabase/server';
import { cleanCurrency, currencyError } from '../../lib/ui/currency';

export type JurisdictionState = { error?: string; message?: string };

const FIELDS = [
  'country',
  'region',
  'city',
  'county',
  'activity_zone',
  'currency',
  'language',
  'tax_system',
  'local_rules',
  'licenses',
] as const;

/**
 * Save the signed-in agent's own location profile. RLS on agent_profiles is
 * self-only (user_id = auth.uid()), so this can only ever write the caller's
 * own row — the form never carries a user id.
 */
export async function saveJurisdiction(_prev: JurisdictionState, formData: FormData): Promise<JurisdictionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée, reconnectez-vous.' };

  const row: Record<string, string> = { user_id: user.id, updated_at: new Date().toISOString() };
  for (const field of FIELDS) row[field] = String(formData.get(field) ?? '').trim();

  const currency = cleanCurrency(row.currency, row.country);
  if (currency.error) return { error: currency.error };
  row.currency = currency.code;

  const { error } = await supabase.from('agent_profiles').upsert(row, { onConflict: 'user_id' });
  if (error) return { error: currencyError(error.message) };

  revalidatePath('/account');
  return { message: 'Localisation enregistrée.' };
}
