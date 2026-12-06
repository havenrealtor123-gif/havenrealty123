import { createClient } from '../supabase/server';
import { createAdminClient } from '../supabase/admin';

/**
 * Server-side authorization for the Platform Admin dashboard.
 *
 * The browser dashboard (public/admin/admin.js) calls the /api/admin/* route
 * handlers. Every handler resolves the caller here: it must be an authenticated
 * Supabase user who is an *active* platform member. The caller's role then gates
 * each module and mutation, mirroring the permission map the prototype used
 * client-side — but enforced on the server, where it actually matters.
 */

export type PlatformRole = 'superadmin' | 'finance' | 'support' | 'technical' | 'analyst';

/** DB role -> French label shown in the UI (what admin.js expects on `user.role`). */
export const ROLE_LABELS: Record<PlatformRole, string> = {
  superadmin: 'Super administrateur',
  finance: 'Finance',
  support: 'Support',
  technical: 'Technique',
  analyst: 'Analyste',
};

/** Modules each role may open, mirroring admin.js `roles`. '*' means all. */
export const ROLE_MODULES: Record<PlatformRole, string[]> = {
  superadmin: ['*'],
  finance: ['dashboard', 'agents', 'subscriptions', 'plans', 'billing', 'analytics', 'audit'],
  support: ['dashboard', 'agents', 'sites', 'support', 'audit'],
  technical: ['dashboard', 'agents', 'sites', 'integrations', 'health', 'audit'],
  analyst: ['dashboard', 'analytics'],
};

export class AdminError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type AdminCaller = {
  userId: string;
  email: string;
  name: string;
  role: PlatformRole;
  roleLabel: string;
};

/**
 * Resolve the signed-in platform admin, or throw AdminError (401/403).
 * Reads the session from cookies (user-scoped client) and the role from
 * platform_members via the service-role client.
 */
export async function requireAdmin(): Promise<AdminCaller> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new AdminError(401, 'Non authentifié.');

  const service = createAdminClient();
  const { data, error } = await service
    .from('platform_members')
    .select('role, name, status')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw new AdminError(500, error.message);
  if (!data) throw new AdminError(403, "Ce compte n'est pas un administrateur de la plateforme.");
  if (data.status !== 'Actif') throw new AdminError(403, 'Compte administrateur suspendu.');

  const role = data.role as PlatformRole;
  return {
    userId: user.id,
    email: user.email ?? '',
    name: data.name || (user.email ?? '').split('@')[0],
    role,
    roleLabel: ROLE_LABELS[role] ?? role,
  };
}

export const isSuper = (r: PlatformRole) => r === 'superadmin';
export const canFinance = (r: PlatformRole) => r === 'superadmin' || r === 'finance';
export const canSupport = (r: PlatformRole) => r === 'superadmin' || r === 'support';
export const canTech = (r: PlatformRole) => r === 'superadmin' || r === 'technical';

/** May this role open this module? */
export function allows(role: PlatformRole, module: string): boolean {
  const mods = ROLE_MODULES[role] ?? [];
  return mods.includes('*') || mods.includes(module);
}

/** Throw unless the predicate holds. */
export function assertRole(ok: boolean): void {
  if (!ok) throw new AdminError(403, 'Droits insuffisants pour cette action.');
}

/** Turn any thrown error into a JSON Response for the route handlers. */
export function errorResponse(err: unknown): Response {
  if (err instanceof AdminError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  const message = err instanceof Error ? err.message : 'Erreur serveur.';
  return Response.json({ error: message }, { status: 500 });
}
