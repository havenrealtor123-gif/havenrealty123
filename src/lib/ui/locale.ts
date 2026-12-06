import { createClient } from '../supabase/server';
import { localeFrom, type AgentLocale } from './format';

/**
 * The signed-in agent's currency + surface unit, read from their jurisdiction
 * profile (agent_profiles.currency / .country, set in Paramètres). Drives how
 * prices and surfaces render across the CRM — $ / ft² in the US, € / m² in the
 * euro zone, etc. Falls back to the euro-zone default (EUR / m²) when there is no
 * session or the profile is unset. RLS on agent_profiles is self-only.
 */
export async function getAgentLocale(): Promise<AgentLocale> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return localeFrom(null, null);

  const { data } = await supabase
    .from('agent_profiles')
    .select('currency, country')
    .eq('user_id', user.id)
    .maybeSingle();
  const row = data as { currency?: string; country?: string } | null;
  return localeFrom(row?.currency, row?.country);
}
