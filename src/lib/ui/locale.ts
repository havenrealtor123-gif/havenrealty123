import { createClient } from '../supabase/server';
import { localeFrom, type AgentLocale } from './format';

/**
 * Currency + surface unit of the active workspace: those of its owner's profile
 * (Paramètres, Localisation), exactly as on the public site. Amounts are stored
 * without a currency, so every member of a team must read them in the same one.
 * Falls back to EUR / m² when there is no session or the profile is unset.
 */
export async function getAgentLocale(): Promise<AgentLocale> {
  const supabase = await createClient();
  const { data: tenant } = await supabase.rpc('haven_active_workspace');
  if (typeof tenant !== 'string') return localeFrom(null, null);
  const { data } = await supabase.rpc('haven_public_locale', { target: tenant });
  const row = data as { currency?: string; country?: string } | null;
  return localeFrom(row?.currency, row?.country);
}
