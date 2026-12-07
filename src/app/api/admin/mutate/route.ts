import { createClient as createJsClient } from '@supabase/supabase-js';
import { createClient } from '../../../../lib/supabase/server';
import { createAdminClient } from '../../../../lib/supabase/admin';
import {
  requireAdmin, errorResponse, assertRole, AdminError,
  isSuper, canFinance, canSupport, canTech, type PlatformRole,
} from '../../../../lib/admin/authz';

export const dynamic = 'force-dynamic';

const LABEL_TO_ROLE: Record<string, PlatformRole> = {
  'Super administrateur': 'superadmin',
  Finance: 'finance',
  Support: 'support',
  Technique: 'technical',
  Analyste: 'analyst',
};

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const RESERVED = new Set(['www', 'api', 'admin', 'app', 'crm', 'mail', 'support', 'login', 'assets', 'static', 'status', 'help', 'dashboard', 'haven']);
const str = (v: unknown) => String(v ?? '').trim();
const randId = (prefix: string) =>
  prefix + '-' + Array.from(crypto.getRandomValues(new Uint8Array(5))).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();

export async function POST(request: Request) {
  try {
    const caller = await requireAdmin();
    const body = (await request.json().catch(() => null)) as { type?: string; payload?: Record<string, unknown> } | null;
    if (!body?.type) throw new AdminError(400, 'Action manquante.');
    const type = body.type;
    const p = body.payload ?? {};

    const db = createAdminClient();
    const role = caller.role;

    // Audit helper: records the admin action (tenant-scoped or platform-wide).
    const audit = async (action: string, target: string, tenantId: string | null = null) => {
      await db.from('audit_events').insert({ tenant_id: tenantId, actor: caller.userId, action, target });
    };

    const ownerOf = async (tenantId: string): Promise<string | null> => {
      const { data } = await db.from('tenant_members').select('user_id').eq('tenant_id', tenantId).eq('role', 'owner').limit(1).maybeSingle();
      return data?.user_id ?? null;
    };

    switch (type) {
      // ---------------- Agents (tenants) : superadmin ----------------
      case 'agent.create': {
        assertRole(isSuper(role));
        const name = str(p.name), company = str(p.company), email = str(p.email).toLowerCase(), city = str(p.city), slug = str(p.slug).toLowerCase();
        const plan = str(p.plan) || 'Standard', status = str(p.status) || 'Essai', renewal = str(p.renewal) || null;
        const password = str(p.password);
        if (!name || !company || !email || !city) throw new AdminError(400, 'Champs obligatoires manquants.');
        if (!SLUG.test(slug) || slug.length < 3 || slug.length > 60 || RESERVED.has(slug)) throw new AdminError(400, 'Sous-domaine invalide ou réservé.');
        if (password.length < 8) throw new AdminError(400, 'Mot de passe temporaire trop court (min. 8).');

        const created = await db.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { haven_skip_auto_tenant: true }, user_metadata: { haven_skip_auto_tenant: true } });
        if (created.error) throw new AdminError(400, created.error.message);
        const ownerId = created.data.user.id;
        let tenantId: string | null = null;
        try {
          const active = status === 'Actif' || status === 'Essai';
          const tenantIns = await db.from('tenants').insert({
            name, company, email, city, plan, status, subscription: status, renewal, active, website: { slug, enabled: true },
          }).select('id').single();
          if (tenantIns.error) throw new AdminError(400, tenantIns.error.message);
          tenantId = tenantIns.data.id as string;
          const memberIns = await db.from('tenant_members').insert({ tenant_id: tenantId, user_id: ownerId, role: 'owner' });
          if (memberIns.error) throw new AdminError(400, memberIns.error.message);
          const siteIns = await db.from('sites').insert({ tenant_id: tenantId, slug, enabled: true });
          if (siteIns.error) throw new AdminError(400, siteIns.error.message);
          await audit('Compte agent créé', email, tenantId);
          return Response.json({ ok: true, id: tenantId });
        } catch (error) {
          if (tenantId) await db.from('tenants').delete().eq('id', tenantId);
          await db.auth.admin.deleteUser(ownerId);
          throw error;
        }
      }
      case 'agent.update': {
        assertRole(isSuper(role));
        const id = str(p.id);
        const name = str(p.name), company = str(p.company), email = str(p.email).toLowerCase(), city = str(p.city), slug = str(p.slug).toLowerCase();
        if (!id || !name || !company || !email || !city) throw new AdminError(400, 'Champs obligatoires manquants.');
        if (!SLUG.test(slug) || slug.length < 3 || slug.length > 60 || RESERVED.has(slug)) throw new AdminError(400, 'Sous-domaine invalide ou réservé.');
        const current = await db.from('tenants').select('name,company,email,city,website').eq('id', id).maybeSingle();
        if (current.error || !current.data) throw new AdminError(404, 'Agent introuvable.');
        const oldSite = await db.from('sites').select('slug').eq('tenant_id', id).maybeSingle();
        if (oldSite.error || !oldSite.data) throw new AdminError(404, 'Site introuvable.');
        const owner = await ownerOf(id);
        if (!owner) throw new AdminError(404, 'Aucun propriétaire pour cet espace.');
        const oldUser = await db.auth.admin.getUserById(owner);
        if (oldUser.error || !oldUser.data.user?.email) throw new AdminError(404, 'Compte de connexion introuvable.');
        const oldEmail = oldUser.data.user.email;
        const website = (current.data.website && typeof current.data.website === 'object' ? current.data.website : {}) as Record<string, unknown>;
        const site = await db.from('sites').update({ slug }).eq('tenant_id', id);
        if (site.error) throw new AdminError(400, site.error.message);
        const upd = await db.from('tenants').update({ name, company, email, city, website: { ...website, slug } }).eq('id', id);
        if (upd.error) {
          await db.from('sites').update({ slug: oldSite.data.slug }).eq('tenant_id', id);
          throw new AdminError(400, upd.error.message);
        }
        if (email !== oldEmail) {
          const auth = await db.auth.admin.updateUserById(owner, { email, email_confirm: true });
          if (auth.error) {
            await db.from('tenants').update(current.data).eq('id', id);
            await db.from('sites').update({ slug: oldSite.data.slug }).eq('tenant_id', id);
            throw new AdminError(400, auth.error.message);
          }
        }
        await audit('Agent modifié', email, id);
        return Response.json({ ok: true });
      }
      case 'agent.toggle': {
        assertRole(isSuper(role));
        const id = str(p.id);
        const cur = await db.from('tenants').select('status,email,subscription').eq('id', id).maybeSingle();
        if (cur.error || !cur.data) throw new AdminError(404, 'Agent introuvable.');
        const next = cur.data.status === 'Suspendu' ? 'Actif' : 'Suspendu';
        if (next === 'Actif' && cur.data.subscription === 'Annulé') throw new AdminError(409, "Réactivez d'abord l'abonnement de cet agent.");
        const upd = await db.from('tenants').update({ status: next, active: next !== 'Suspendu' }).eq('id', id);
        if (upd.error) throw new AdminError(400, upd.error.message);
        await audit('Accès agent ' + next.toLowerCase(), cur.data.email ?? id, id);
        return Response.json({ ok: true });
      }
      case 'agent.reset': {
        assertRole(isSuper(role));
        const id = str(p.id), password = str(p.password);
        if (password.length < 8) throw new AdminError(400, 'Mot de passe trop court (min. 8).');
        const owner = await ownerOf(id);
        if (!owner) throw new AdminError(404, 'Aucun propriétaire pour cet espace.');
        const r = await db.auth.admin.updateUserById(owner, { password });
        if (r.error) throw new AdminError(400, r.error.message);
        await audit('Mot de passe agent réinitialisé', id, id);
        return Response.json({ ok: true });
      }

      // ---------------- Admin accounts (platform_members) : superadmin ----------------
      case 'user.create': {
        assertRole(isSuper(role));
        const name = str(p.name), email = str(p.email).toLowerCase(), password = str(p.password);
        const dbRole = LABEL_TO_ROLE[str(p.role)];
        const status = str(p.status) || 'Actif';
        if (!name || !email || !dbRole) throw new AdminError(400, 'Champs obligatoires manquants.');
        if (password.length < 8) throw new AdminError(400, 'Mot de passe trop court (min. 8).');
        if (dbRole === 'superadmin') throw new AdminError(400, "Il ne peut y avoir qu'un seul super administrateur.");
        const created = await db.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { haven_skip_auto_tenant: true }, user_metadata: { haven_skip_auto_tenant: true } });
        if (created.error) throw new AdminError(400, created.error.message);
        const ins = await db.from('platform_members').insert({ user_id: created.data.user.id, role: dbRole, name, status });
        if (ins.error) { await db.auth.admin.deleteUser(created.data.user.id); throw new AdminError(400, ins.error.message); }
        await audit('Compte administrateur créé', email);
        return Response.json({ ok: true });
      }
      case 'user.update': {
        assertRole(isSuper(role));
        const id = str(p.id), name = str(p.name), email = str(p.email).toLowerCase(), status = str(p.status) || 'Actif';
        const dbRole = LABEL_TO_ROLE[str(p.role)];
        if (!id || !name || !email || !dbRole) throw new AdminError(400, 'Champs obligatoires manquants.');
        if (id === caller.userId && (dbRole !== 'superadmin' || status !== 'Actif')) {
          throw new AdminError(400, 'Vous ne pouvez pas retirer vos propres droits de super administrateur.');
        }
        if (dbRole === 'superadmin' && id !== caller.userId) {
          throw new AdminError(400, "Il ne peut y avoir qu'un seul super administrateur.");
        }
        const oldUser = await db.auth.admin.getUserById(id);
        if (oldUser.error || !oldUser.data.user?.email) throw new AdminError(404, 'Compte administrateur introuvable.');
        const oldMember = await db.from('platform_members').select('name,role,status').eq('user_id', id).maybeSingle();
        if (oldMember.error || !oldMember.data) throw new AdminError(404, 'Compte administrateur introuvable.');
        const upd = await db.from('platform_members').update({ name, role: dbRole, status }).eq('user_id', id);
        if (upd.error) throw new AdminError(400, upd.error.message);
        if (email !== oldUser.data.user.email) {
          const auth = await db.auth.admin.updateUserById(id, { email, email_confirm: true });
          if (auth.error) {
            await db.from('platform_members').update(oldMember.data).eq('user_id', id);
            throw new AdminError(400, auth.error.message);
          }
        }
        await audit('Compte administrateur modifié', id);
        return Response.json({ ok: true });
      }
      case 'user.reset': {
        assertRole(isSuper(role));
        const id = str(p.id), password = str(p.password);
        if (password.length < 8) throw new AdminError(400, 'Mot de passe trop court (min. 8).');
        const r = await db.auth.admin.updateUserById(id, { password });
        if (r.error) throw new AdminError(400, r.error.message);
        await audit('Mot de passe administrateur réinitialisé', id);
        return Response.json({ ok: true });
      }

      // ---------------- Subscriptions : finance ----------------
      case 'subscription.update': {
        assertRole(canFinance(role));
        const id = str(p.id), plan = str(p.plan), subscription = str(p.subscription), renewal = str(p.renewal) || null;
        if (!id || !plan || !subscription) throw new AdminError(400, 'Champs obligatoires manquants.');
        const cur = await db.from('tenants').select('status,email').eq('id', id).maybeSingle();
        if (!cur.data) throw new AdminError(404, 'Agent introuvable.');
        const patch: Record<string, unknown> = { plan, subscription, renewal };
        if (subscription === 'Annulé') { patch.status = 'Résilié'; patch.active = false; }
        else if (cur.data.status === 'Résilié') { patch.status = subscription === 'Essai' ? 'Essai' : 'Actif'; patch.active = true; }
        else if (cur.data.status !== 'Suspendu') { patch.status = subscription === 'Essai' ? 'Essai' : 'Actif'; patch.active = true; }
        const upd = await db.from('tenants').update(patch).eq('id', id);
        if (upd.error) throw new AdminError(400, upd.error.message);
        await audit('Abonnement modifié', cur.data.email ?? id, id);
        return Response.json({ ok: true });
      }

      // ---------------- Plans : finance ----------------
      case 'plan.update': {
        assertRole(canFinance(role));
        const name = str(p.name);
        const price = Number(p.price), description = str(p.description);
        if (!name || !Number.isFinite(price) || price < 0) throw new AdminError(400, 'Tarif invalide.');
        const upd = await db.from('plans').update({ price, description }).eq('name', name).select('name');
        if (upd.error) throw new AdminError(400, upd.error.message);
        if (!upd.data?.length) throw new AdminError(404, 'Offre introuvable.');
        await audit('Tarif modifié', name);
        return Response.json({ ok: true });
      }

      // ---------------- Billing : finance ----------------
      case 'invoice.create': {
        assertRole(canFinance(role));
        const tenant = str(p.tenant), amount = Number(p.amount), due = str(p.due) || null, status = str(p.status) || 'En attente';
        if (!tenant || !Number.isFinite(amount) || amount < 0) throw new AdminError(400, 'Montant invalide.');
        const id = randId('INV');
        const ins = await db.from('invoices').insert({ id, tenant_id: tenant, amount, due, status });
        if (ins.error) throw new AdminError(400, ins.error.message);
        await audit('Facture créée', id, tenant);
        return Response.json({ ok: true, id });
      }
      case 'invoice.update': {
        assertRole(canFinance(role));
        const id = str(p.id), status = str(p.status);
        if (!id || !status) throw new AdminError(400, 'Statut manquant.');
        const upd = await db.from('invoices').update({ status }).eq('id', id).select('id');
        if (upd.error) throw new AdminError(400, upd.error.message);
        if (!upd.data?.length) throw new AdminError(404, 'Facture introuvable.');
        await audit('Statut facture modifié', id);
        return Response.json({ ok: true });
      }

      // ---------------- Sites : technical ----------------
      case 'site.update': {
        assertRole(canTech(role));
        const id = str(p.id), siteStatus = str(p.siteStatus);
        if (!id) throw new AdminError(400, 'Agent manquant.');
        const suspended = siteStatus === 'Suspendu';
        const upd = await db.from('sites').update({ suspended }).eq('tenant_id', id).select('tenant_id');
        if (upd.error) throw new AdminError(400, upd.error.message);
        if (!upd.data?.length) throw new AdminError(404, 'Site introuvable.');
        await audit('Visibilité du site modifiée', id, id);
        return Response.json({ ok: true });
      }
      case 'site.domainOff': {
        assertRole(canTech(role));
        const id = str(p.id), hostname = str(p.hostname);
        if (!id || !hostname) throw new AdminError(400, 'Domaine manquant.');
        const { data: tenant, error: readError } = await db.from('tenants').select('website').eq('id', id).maybeSingle();
        if (readError || !tenant) throw new AdminError(404, 'Agent introuvable.');
        const website = (tenant.website ?? {}) as { domains?: { id: string; name: string; status: string; verifiedAt?: string | null }[]; primaryDomainId?: string };
        const domains = Array.isArray(website.domains) ? website.domains : [];
        const domain = domains.find(d => d.id === hostname || d.name === hostname);
        if (!domain) throw new AdminError(404, 'Domaine introuvable.');
        const next = { ...website, domains: domains.map(d => d === domain ? { ...d, status: 'disconnected', verifiedAt: null } : d), primaryDomainId: website.primaryDomainId === domain.id ? 'haven' : website.primaryDomainId };
        const upd = await db.from('tenants').update({ website: next }).eq('id', id);
        if (upd.error) throw new AdminError(400, upd.error.message);
        await db.from('domains').update({ verified: false, is_primary: false }).eq('tenant_id', id).eq('hostname', domain.name);
        await audit('Domaine déconnecté', hostname, id);
        return Response.json({ ok: true });
      }

      // ---------------- Integrations : technical ----------------
      case 'integration.update': {
        assertRole(canTech(role));
        const name = str(p.name), status = str(p.status), notes = str(p.notes);
        if (!name) throw new AdminError(400, 'Intégration manquante.');
        const upd = await db.from('integrations').update({ status, notes }).eq('name', name).select('name');
        if (upd.error) throw new AdminError(400, upd.error.message);
        if (!upd.data?.length) throw new AdminError(404, 'Intégration introuvable.');
        await audit('Intégration configurée', name);
        return Response.json({ ok: true });
      }

      // ---------------- Support : support ----------------
      case 'ticket.create': {
        assertRole(canSupport(role));
        const tenant = str(p.tenant) || null, subject = str(p.subject), priority = str(p.priority) || 'Normale', status = str(p.status) || 'Ouvert', notes = str(p.notes);
        if (!subject) throw new AdminError(400, 'Sujet manquant.');
        const id = randId('SUP');
        const ins = await db.from('support_tickets').insert({ id, tenant_id: tenant, subject, priority, status, notes });
        if (ins.error) throw new AdminError(400, ins.error.message);
        await audit('Ticket créé', id, tenant);
        return Response.json({ ok: true, id });
      }
      case 'ticket.update': {
        assertRole(canSupport(role));
        const id = str(p.id), subject = str(p.subject), priority = str(p.priority), status = str(p.status), notes = str(p.notes);
        if (!id) throw new AdminError(400, 'Ticket manquant.');
        const upd = await db.from('support_tickets').update({ subject, priority, status, notes }).eq('id', id).select('id');
        if (upd.error) throw new AdminError(400, upd.error.message);
        if (!upd.data?.length) throw new AdminError(404, 'Ticket introuvable.');
        await audit('Ticket modifié', id);
        return Response.json({ ok: true });
      }

      // ---------------- Settings : superadmin ----------------
      case 'settings.update': {
        assertRole(isSuper(role));
        const name = str(p.name), support_email = str(p.supportEmail), notes = str(p.notes);
        const trial_days = Number(p.trialDays);
        if (!name || !support_email) throw new AdminError(400, 'Champs obligatoires manquants.');
        if (!Number.isInteger(trial_days) || trial_days < 1 || trial_days > 90) throw new AdminError(400, "Durée d'essai invalide (1–90).");
        const upd = await db.from('platform_settings').update({ name, support_email, trial_days, notes }).eq('id', true).select('id');
        if (upd.error) throw new AdminError(400, upd.error.message);
        if (!upd.data?.length) throw new AdminError(404, 'Configuration introuvable.');
        await audit('Configuration modifiée', name);
        return Response.json({ ok: true });
      }

      // ---------------- Self profile password : any admin ----------------
      case 'profile.password': {
        const current = str(p.current), password = str(p.password);
        if (password.length < 8) throw new AdminError(400, 'Nouveau mot de passe trop court (min. 8).');
        const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
        const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
        const check = createJsClient(url, pub, { auth: { persistSession: false, autoRefreshToken: false } });
        const verify = await check.auth.signInWithPassword({ email: caller.email, password: current });
        if (verify.error) throw new AdminError(400, 'Mot de passe actuel incorrect.');
        const supabase = await createClient();
        const r = await supabase.auth.updateUser({ password });
        if (r.error) throw new AdminError(400, r.error.message);
        await audit('Mot de passe personnel modifié', caller.email);
        return Response.json({ ok: true });
      }

      // ---------------- Website templates : superadmin ----------------
      case 'template.create': {
        assertRole(isSuper(role));
        const id = str(p.id), name = str(p.name), description = str(p.description), layout = str(p.layout), minimum = str(p.minimum);
        const order = Array.isArray(p.order) ? (p.order as string[]) : [];
        if (!id || !name || !SLUG.test(id)) throw new AdminError(400, 'Identifiant de modèle invalide.');
        const tpl = await db.from('templates').insert({ id, name, description });
        if (tpl.error) throw new AdminError(400, tpl.error.message);
        const ver = await db.from('template_versions').insert({ template_id: id, version: 1, renderer: layout, minimum_plan: minimum, section_order: order, status: 'draft' });
        if (ver.error) {
          await db.from('templates').delete().eq('id', id);
          throw new AdminError(400, ver.error.message);
        }
        await audit('Modèle créé', id);
        return Response.json({ ok: true, id });
      }
      case 'template.version': {
        assertRole(isSuper(role));
        const template_id = str(p.template_id), layout = str(p.layout), minimum = str(p.minimum);
        const order = Array.isArray(p.order) ? (p.order as string[]) : [];
        if (!template_id) throw new AdminError(400, 'Modèle manquant.');
        const last = await db.from('template_versions').select('version').eq('template_id', template_id).order('version', { ascending: false }).limit(1).maybeSingle();
        if (last.error) throw new AdminError(400, last.error.message);
        const next = (last.data?.version ?? 0) + 1;
        const ver = await db.from('template_versions').insert({ template_id, version: next, renderer: layout, minimum_plan: minimum, section_order: order, status: 'draft' });
        if (ver.error) throw new AdminError(400, ver.error.message);
        await audit('Modèle · nouvelle version', template_id + ' v' + next);
        return Response.json({ ok: true, version: next });
      }
      case 'template.publish':
      case 'template.archive': {
        assertRole(isSuper(role));
        const template_id = str(p.template_id), version = Number(p.version);
        if (!template_id || !Number.isInteger(version)) throw new AdminError(400, 'Version manquante.');
        const status = type === 'template.publish' ? 'published' : 'archived';
        const upd = await db.from('template_versions').update({ status }).eq('template_id', template_id).eq('version', version).select('template_id');
        if (upd.error) throw new AdminError(400, upd.error.message);
        if (!upd.data?.length) throw new AdminError(404, 'Version introuvable.');
        await audit('Modèle · ' + (status === 'published' ? 'Publié' : 'Archivé'), template_id + ' v' + version);
        return Response.json({ ok: true });
      }
      case 'template.delete': {
        assertRole(isSuper(role));
        const template_id = str(p.template_id);
        if (!template_id || !SLUG.test(template_id)) throw new AdminError(400, 'Identifiant de modèle invalide.');
        const versions = await db.from('template_versions').select('version,design').eq('template_id', template_id);
        if (versions.error) throw new AdminError(400, versions.error.message);
        const result = await db.rpc('haven_delete_template', { model: template_id, actor_id: caller.userId });
        if (result.error) {
          const blocked = result.error.code === '23503';
          throw new AdminError(blocked ? 409 : 400, result.error.message);
        }
        const packagePaths: string[] = [];
        const assetPaths: string[] = [];
        for (const version of versions.data ?? []) {
          const prefix = `${template_id}/v${version.version}/`;
          const archivePath = (version.design as { archivePath?: unknown } | null)?.archivePath;
          if (typeof archivePath === 'string' && archivePath.startsWith(prefix)) {
            packagePaths.push(archivePath);
            assetPaths.push(...['hero.mp4', 'hero-poster.png', 'architecture.svg'].map(name => prefix + name));
          }
        }
        const [packages, assets] = await Promise.all([
          packagePaths.length ? db.storage.from('haven-template-packages').remove(packagePaths) : Promise.resolve({ error: null }),
          assetPaths.length ? db.storage.from('haven-template-assets').remove(assetPaths) : Promise.resolve({ error: null }),
        ]);
        return Response.json({ ok: true, warning: packages.error || assets.error ? 'Modèle supprimé ; le nettoyage de certains fichiers stockés reste à vérifier.' : undefined });
      }

      default:
        throw new AdminError(400, 'Action inconnue : ' + type);
    }
  } catch (err) {
    return errorResponse(err);
  }
}
