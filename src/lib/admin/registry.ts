import { createAdminClient } from '../supabase/admin';
import { ROLE_LABELS, type AdminCaller, type PlatformRole } from './authz';

/**
 * Assemble the admin "registry": the single JSON object the browser dashboard
 * (public/admin/admin.js) renders from. It keeps the exact shape the prototype
 * used in localStorage, so the dashboard's rendering code stays unchanged — only
 * its data source moves from localStorage to Supabase (read here with the
 * service-role client, after the caller was authorized by requireAdmin()).
 */

type Counts = { properties: number; leads: number; inquiries: number; published: number };

export async function buildRegistry(caller: AdminCaller) {
  const db = createAdminClient();

  const [
    tenantsRes,
    sitesRes,
    domainsRes,
    propsRes,
    leadsRes,
    inquiriesRes,
    plansRes,
    invoicesRes,
    ticketsRes,
    integrationsRes,
    settingsRes,
    membersRes,
    auditRes,
  ] = await Promise.all([
    db.from('tenants').select('id,name,email,company,city,plan,status,subscription,renewal,created_at,website,active'),
    db.from('sites').select('tenant_id,slug,enabled,suspended'),
    db.from('domains').select('hostname,tenant_id,verified,is_primary'),
    db.from('properties').select('tenant_id,published'),
    db.from('leads').select('tenant_id'),
    db.from('inquiries').select('tenant_id'),
    db.from('plans').select('name,price,description,sort').order('sort'),
    db.from('invoices').select('id,tenant_id,amount,status,issued_at,due').order('issued_at', { ascending: false }),
    db.from('support_tickets').select('id,tenant_id,subject,priority,status,notes,created_at').order('created_at', { ascending: false }),
    db.from('integrations').select('name,status,notes'),
    db.from('platform_settings').select('*').eq('id', true).maybeSingle(),
    db.from('platform_members').select('user_id,role,name,status,created_at'),
    db.from('audit_events').select('id,actor,action,target,created_at').order('created_at', { ascending: false }).limit(300),
  ]);

  const firstError = [
    tenantsRes, sitesRes, domainsRes, propsRes, leadsRes, inquiriesRes,
    plansRes, invoicesRes, ticketsRes, integrationsRes, settingsRes, membersRes, auditRes,
  ].find((r) => r.error);
  if (firstError?.error) throw new Error(firstError.error.message);

  // Resolve auth emails for platform members and audit actors.
  const emailById = new Map<string, string>();
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) break;
    for (const u of data.users) if (u.email) emailById.set(u.id, u.email);
    if (data.users.length < 200) break;
  }

  // Per-tenant aggregates.
  const counts = new Map<string, Counts>();
  const bump = (id: string, key: keyof Counts, n = 1) => {
    const c = counts.get(id) ?? { properties: 0, leads: 0, inquiries: 0, published: 0 };
    c[key] += n;
    counts.set(id, c);
  };
  for (const p of propsRes.data ?? []) { bump(p.tenant_id, 'properties'); if (p.published) bump(p.tenant_id, 'published'); }
  for (const l of leadsRes.data ?? []) bump(l.tenant_id, 'leads');
  for (const i of inquiriesRes.data ?? []) bump(i.tenant_id, 'inquiries');

  const siteByTenant = new Map((sitesRes.data ?? []).map((s) => [s.tenant_id, s]));
  const domainsByTenant = new Map<string, { id: string; name: string; status: string }[]>();
  for (const d of domainsRes.data ?? []) {
    const list = domainsByTenant.get(d.tenant_id) ?? [];
    list.push({ id: d.hostname, name: d.hostname, status: d.verified ? 'verified' : 'pending' });
    domainsByTenant.set(d.tenant_id, list);
  }

  const tenants = (tenantsRes.data ?? []).map((t) => {
    const site = siteByTenant.get(t.id);
    const c = counts.get(t.id) ?? { properties: 0, leads: 0, inquiries: 0, published: 0 };
    const website = (t.website && typeof t.website === 'object' ? t.website : {}) as { enabled?: boolean; domains?: { id: string; name: string; status: string }[] };
    const siteStatus = site?.suspended ? 'Suspendu' : website.enabled === false ? 'Désactivé' : 'Actif';
    return {
      id: t.id,
      name: t.name,
      email: t.email ?? '',
      company: t.company ?? '',
      city: t.city ?? '',
      plan: t.plan,
      status: t.status,
      subscription: t.subscription,
      created: t.created_at,
      renewal: t.renewal,
      slug: site?.slug ?? '',
      siteStatus,
      platformSiteStatus: site?.suspended ? 'Suspendu' : 'Actif',
      websiteEnabled: website.enabled !== false,
      counts: c,
      domains: Array.isArray(website.domains) ? website.domains.map(d => ({ id: d.id, name: d.name, status: d.status })) : domainsByTenant.get(t.id) ?? [],
    };
  });

  const users = (membersRes.data ?? []).map((m) => ({
    id: m.user_id,
    name: m.name || (emailById.get(m.user_id) ?? '').split('@')[0],
    email: emailById.get(m.user_id) ?? '',
    role: ROLE_LABELS[m.role as PlatformRole] ?? m.role,
    status: m.status,
    created: m.created_at,
  }));

  const invoices = (invoicesRes.data ?? []).map((i) => ({
    id: i.id, tenant: i.tenant_id, amount: Number(i.amount), status: i.status, date: i.issued_at, due: i.due,
  }));

  const tickets = (ticketsRes.data ?? []).map((t) => ({
    id: t.id, tenant: t.tenant_id, subject: t.subject, priority: t.priority, status: t.status, notes: t.notes, created: t.created_at,
  }));

  const plans = (plansRes.data ?? []).map((p) => ({ name: p.name, price: Number(p.price), description: p.description }));

  const integrations = (integrationsRes.data ?? []).map((i) => ({ name: i.name, status: i.status, notes: i.notes }));

  const audit = (auditRes.data ?? []).map((a) => ({
    id: String(a.id),
    date: a.created_at,
    actor: emailById.get(a.actor ?? '') ?? a.actor ?? 'Système',
    action: a.action,
    target: a.target,
  }));

  const s = settingsRes.data;
  const settings = {
    name: s?.name ?? 'Haven',
    supportEmail: s?.support_email ?? 'support@haven.example',
    currency: s?.currency ?? 'USD',
    trialDays: s?.trial_days ?? 14,
    registration: s?.registration ?? true,
    notes: s?.notes ?? '',
  };

  return {
    version: 1,
    tenants,
    users,
    plans,
    invoices,
    tickets,
    integrations,
    audit,
    settings,
    currentUser: { id: caller.userId, name: caller.name, email: caller.email, role: caller.roleLabel },
  };
}
