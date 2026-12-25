import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '../supabase/server';
import { localeFrom, type AgentLocale } from '../ui/format';
import { mlsForAi, type MlsForAi } from '../mls/ai';

/**
 * Who the AI assistant is acting for. Every assistant tool call is executed
 * with this context: the Supabase client is the *user's* client, so Row Level
 * Security scopes every read and write to the user's tenant, and `canEdit`
 * mirrors `haven_access(tenant, true)` (owner/editor) so write actions are also
 * refused in application code with a clear message instead of a bare RLS error.
 */
export type AgentJurisdiction = {
  country: string;
  region: string;
  city: string;
  county: string;
  activity_zone: string;
  currency: string;
  language: string;
  tax_system: string;
  local_rules: string;
  licenses: string;
};

export type AgentContext = {
  userId: string;
  email: string;
  tenantId: string;
  tenantName: string;
  plan: string;
  role: 'owner' | 'editor' | 'viewer';
  canEdit: boolean;
  members: { user_id: string; email: string; role: string }[];
  /** The agent's own location profile (RLS self-only), or null if not set. */
  jurisdiction: AgentJurisdiction | null;
  supabase: SupabaseClient;
  /** Currency and unit of the workspace's amounts, as in the CRM and on the site. */
  locale: AgentLocale;
  /** What the assistant may do with MLS data; closed by default. */
  mls: MlsForAi;
};

type Membership = { tenant_id: string; role: string; tenants: { name: string; plan: string } | null };

/**
 * Resolve the signed-in user's assistant context, or a reason why it is
 * unavailable. Returns `{ error: 'auth' }` when there is no session and
 * `{ error: 'tenant' }` when the account has no workspace.
 */
export async function getAgentContext(): Promise<
  { ok: true; context: AgentContext } | { ok: false; error: 'auth' | 'tenant' }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'auth' };

  // Visible only through the user's own membership (RLS).
  const { data: memberships } = await supabase
    .from('tenant_members')
    .select('tenant_id, role, tenants(name, plan)')
    .limit(1);

  // Without generated DB types supabase-js widens the to-one embed to an
  // array, so cast through `unknown` (same pattern as /account).
  const membership = ((memberships ?? []) as unknown as Membership[])[0];
  if (!membership) return { ok: false, error: 'tenant' };

  const role = (['owner', 'editor', 'viewer'].includes(membership.role) ? membership.role : 'viewer') as
    | 'owner'
    | 'editor'
    | 'viewer';

  // haven_members is readable by any member of the tenant, so an editor can
  // also see who a lead or task may be assigned to.
  const { data: memberData } = await supabase.rpc('haven_members', { target: membership.tenant_id });

  // The agent's own jurisdiction profile (RLS restricts the row to this user).
  // Tolerate the table being absent (migration not yet applied) by treating it
  // as "not set" rather than failing the whole request.
  let jurisdiction: AgentJurisdiction | null = null;
  const { data: profile } = await supabase
    .from('agent_profiles')
    .select('country, region, city, county, activity_zone, currency, language, tax_system, local_rules, licenses')
    .eq('user_id', user.id)
    .maybeSingle();
  if (profile) jurisdiction = profile as AgentJurisdiction;

  const { data: place } = await supabase.rpc('haven_public_locale', { target: membership.tenant_id });
  const owner = place as { currency?: string; country?: string } | null;

  return {
    ok: true,
    context: {
      userId: user.id,
      email: user.email ?? '',
      tenantId: membership.tenant_id,
      tenantName: membership.tenants?.name ?? 'Mon espace',
      plan: membership.tenants?.plan ?? 'Standard',
      role,
      canEdit: role === 'owner' || role === 'editor',
      members: (memberData ?? []) as { user_id: string; email: string; role: string }[],
      jurisdiction,
      supabase,
      locale: localeFrom(owner?.currency, owner?.country),
      mls: await mlsForAi(membership.tenant_id, user.id),
    },
  };
}
