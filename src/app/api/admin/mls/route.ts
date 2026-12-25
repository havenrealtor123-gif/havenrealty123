import { createAdminClient } from '../../../../lib/supabase/admin';
import { AdminError, assertRole, canTech, errorResponse, isSuper, requireAdmin } from '../../../../lib/admin/authz';
import { mailReady } from '../../../../lib/mls/alerts';
import { encryptionReady } from '../../../../lib/mls/crypto';
import { DEMO_MAPPING, demoFetch } from '../../../../lib/mls/demo';
import { FLAGS } from '../../../../lib/mls/flags';
import { currencyCode } from '../../../../lib/ui/format';
import { adapterFor, callMls, clientFor, loadConfig, readSecret, rows, saveSecret } from '../../../../lib/mls/server';
import { MlsError, type DemoFailure, type MlsConfig, type MlsConnection, type MlsStatus } from '../../../../lib/mls/types';

export const dynamic = 'force-dynamic';

const text = (value: unknown, max = 200) => String(value ?? '').trim().slice(0, max);
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const ids = (value: unknown) => [...new Set((Array.isArray(value) ? value : []).map((v) => String(v)).filter((v) => UUID.test(v)))];
const codes = (value: unknown) => (Array.isArray(value) ? value : text(value, 1000).split(',')).map((v) => String(v).trim().slice(0, 60)).filter(Boolean).slice(0, 30);

/** Status codes of this MLS; an empty list keeps the usual ones. */
const statuses = (value: unknown) => Object.fromEntries((['Actif', 'Sous contrat', 'Vendu'] as MlsStatus[]).map((name) => [name, codes((value as Record<string, unknown> | undefined)?.[name])]).filter(([, list]) => list.length));

/** Everything the panel shows. Real figures only, and never a secret: just which ones exist. */
export async function GET() {
  try {
    const caller = await requireAdmin();
    assertRole(canTech(caller.role));
    const db = createAdminClient();
    const day = new Date(Date.now() - 864e5).toISOString(), window = new Date(Date.now() - 3_600_000).toISOString();
    const count = (table: string) => db.from(table).select('*', { count: 'exact', head: true });
    const [flags, configs, secrets, connections, tenants, logs, usage, own, waiting, failed, published] = await Promise.all([
      db.from('feature_flags').select('key, mode, tenants'), db.from('mls_configs').select('*').order('created_at'), db.from('mls_secrets').select('config_id, name, updated_at').not('config_id', 'is', null),
      db.from('mls_connections').select('id, config_id, tenant_id, status, account_name, last_sync_at, last_error').order('created_at', { ascending: false }).limit(200),
      db.from('tenants').select('id, name, company').order('name').limit(1000),
      db.from('mls_logs').select('id, config_id, level, event, message, created_at').order('id', { ascending: false }).limit(40),
      db.from('mls_api_usage').select('config_id, bucket, calls').gte('bucket', window),
      count('properties').neq('source', 'manual'), count('mls_sync_jobs').in('status', ['queued', 'running']), count('mls_sync_jobs').eq('status', 'failed').gte('finished_at', day),
      count('properties').neq('source', 'manual').eq('published', true),
    ]);
    const all = rows<MlsConnection[]>(connections);
    return Response.json({
      canEdit: isSuper(caller.role), labels: FLAGS, flags: rows(flags), configs: rows(configs), secrets: rows(secrets), connections: all, tenants: rows(tenants), logs: rows(logs), usage: rows(usage),
      figures: { connections: all.filter((c) => c.status === 'active').length, broken: all.filter((c) => c.status !== 'active').length, listings: own.count ?? 0, published: published.count ?? 0, waiting: waiting.count ?? 0, failed: failed.count ?? 0 },
      ready: { encryption: encryptionReady(), cron: Boolean(process.env.CRON_SECRET), mail: mailReady() },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const caller = await requireAdmin();
    assertRole(isSuper(caller.role));
    const body = (await request.json().catch(() => null)) as { type?: string; payload?: Record<string, unknown> } | null;
    const type = body?.type, p = body?.payload ?? {}, db = createAdminClient();
    const audit = (action: string, target: string) => db.from('audit_events').insert({ tenant_id: null, actor: caller.userId, action, target });
    const id = text(p.id, 36);
    /** The rules of the database, in words. */
    const store = async (patch: Record<string, unknown>) => {
      const result = id ? await db.from('mls_configs').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id).select('id').maybeSingle() : await db.from('mls_configs').insert(patch).select('id').single();
      const rule = Object.entries({
        mls_public_needs_idx: 'Publication et recherche IDX exigent une clé de rôle IDX.', mls_rights_need_proof: 'Indiquez la référence de l’accord (licence MLS) avant d’ouvrir un droit.',
        mls_indexing_needs_rights: 'L’indexation par Google exige une clé de rôle IDX et la référence de l’accord.',
        mls_demo_is_isolated: 'Le mode Démonstration s’attribue à des agents précis.', mls_live_is_tested: 'Testez la connexion avec succès avant de passer en production.', mls_token_is_single: 'Un jeton d’accès appartient à un seul agent : sélectionnez-le, et lui seul.',
      }).find(([name]) => result.error?.message.includes(name))?.[1];
      if (rule) throw new AdminError(400, rule);
      return rows<{ id: string } | null>(result)?.id ?? '';
    };

    switch (type) {
      case 'flag': {
        const key = text(p.key), mode = text(p.mode);
        if (!(key in FLAGS) || !['off', 'selected', 'on'].includes(mode)) throw new AdminError(400, 'Module inconnu.');
        rows(await db.from('feature_flags').update({ mode, tenants: ids(p.tenants), updated_at: new Date().toISOString() }).eq('key', key));
        await audit(`Module MLS : ${mode === 'on' ? 'activé pour tous' : mode === 'off' ? 'désactivé' : 'agents choisis'}`, FLAGS[key as keyof typeof FLAGS]);
        break;
      }
      case 'config': {
        const before = id ? await loadConfig(db, id) : null;
        const origin = text(p.site_origin), method = p.auth_method === 'token' ? 'token' : 'oidc', mode = text(p.mode) || 'disabled';
        if (!text(p.name, 80)) throw new AdminError(400, 'Donnez un nom à cette configuration.');
        if (origin && !/^https:\/\/[a-z0-9.-]+(:\d+)?$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) throw new AdminError(400, 'Adresse de HAVEN invalide (exemple : https://app.exemple.com).');
        if (mode === 'demo' && (method !== 'oidc' || p.adapter === 'reso')) throw new AdminError(400, 'La démonstration utilise la connexion OpenID et l’API Spark.');
        const mapping = p.mapping as Record<string, unknown> | undefined;
        // Another key, another host or another right: the previous test proves nothing any more.
        const changed = before && (['adapter', 'api_role', 'client_id', 'replication'] as const).some((key) => String(before[key]) !== String(key === 'replication' ? p[key] === true : text(p[key])));
        if (before && before.mode !== mode && (before.mode === 'demo' || mode === 'demo')) {
          const { count } = await db.from('mls_connections').select('id', { count: 'exact', head: true }).eq('config_id', id);
          if (count) throw new AdminError(400, 'Des agents sont connectés : déconnectez-les avant de passer de la démonstration à la production, ou l’inverse.');
        }
        const currency = currencyCode(text(p.currency) || 'USD');
        if (!currency) throw new AdminError(400, 'Devise inconnue. Indiquez son code à trois lettres, par exemple USD.');
        if (before && before.currency !== currency) {
          const { count } = await db.from('mls_connections').select('id', { count: 'exact', head: true }).eq('config_id', id);
          if (count) throw new AdminError(400, 'Des agents sont connectés : leurs annonces sont dans la devise actuelle. Déconnectez-les avant d’en changer.');
        }
        const saved = await store({
          name: text(p.name, 80), mode: changed && mode === 'live' ? 'disabled' : mode, adapter: p.adapter === 'reso' ? 'reso' : 'spark', auth_method: method,
          api_role: ['idx', 'vow'].includes(text(p.api_role)) ? text(p.api_role) : 'private', client_id: text(p.client_id, 300), site_origin: origin,
          replication: p.replication === true, shared_catalog: p.shared_catalog === true, currency, tenants: ids(p.tenants),
          own_minutes: Number(p.own_minutes) || 15, saved_minutes: Number(p.saved_minutes) || 30, reconcile_hours: Number(p.reconcile_hours) || 12, quota: Number(p.quota) || 1500,
          allow_publication: p.allow_publication === true, allow_idx_search: p.allow_idx_search === true, allow_ai: p.allow_ai === true, allow_indexing: p.allow_indexing === true,
          license_reference: text(p.license_reference), license_until: /^\d{4}-\d\d-\d\d$/.test(text(p.license_until)) ? text(p.license_until) : null, suspended: p.suspended === true,
          mapping: mode === 'demo' ? DEMO_MAPPING : { rental: codes(mapping?.rental), land: codes(mapping?.land), statuses: statuses(mapping?.statuses), ...(mapping?.types ? { types: mapping.types } : {}) },
          ...(changed ? { tested_at: null, test_message: 'À tester de nouveau' } : {}),
        });
        await audit(before ? 'Configuration MLS modifiée' : 'Configuration MLS créée', `${text(p.name, 80)} · ${mode}`);
        return Response.json({ ok: true, id: saved, message: changed && mode === 'live' ? 'Enregistré. La clé a changé : testez la connexion avant de repasser en production.' : 'Enregistré.' });
      }
      case 'secret': {
        const config = await loadConfig(db, id), name = config.auth_method === 'token' ? 'access_token' : 'client_secret', value = text(p.value, 4000);
        if (!value) throw new AdminError(400, 'Collez le secret.');
        if (!encryptionReady()) throw new AdminError(400, 'Ajoutez d’abord MLS_ENCRYPTION_KEY aux variables du serveur (32 octets en base64).');
        await saveSecret(db, { config_id: id }, name, value);
        rows(await db.from('mls_configs').update({ tested_at: null, test_message: 'À tester de nouveau', ...(config.mode === 'live' ? { mode: 'disabled' } : {}) }).eq('id', id));
        await audit('Secret MLS remplacé', config.name);
        break;
      }
      case 'test': return Response.json({ ok: true, message: await test(id) });
      case 'demo': {
        const config = await loadConfig(db, id);
        if (config.mode !== 'demo') throw new AdminError(400, 'Réservé au mode Démonstration.');
        const failure = text(p.failure) as DemoFailure, bump = text(p.bump);
        const demo = { ...config.demo, at: new Date(Date.now() - 2000).toISOString() };
        if (bump === 'price' || bump === 'fresh' || bump === 'removed') demo[bump] = (demo[bump] ?? 0) + 1;
        else demo.failure = ['down', 'quota', 'expired', 'permission', 'invalid'].includes(failure) ? failure : '';
        rows(await db.from('mls_configs').update({ demo }).eq('id', id));
        break;
      }
      case 'delete': {
        const config = await loadConfig(db, id);
        const { count } = await db.from('mls_connections').select('id', { count: 'exact', head: true }).eq('config_id', id);
        if (count) throw new AdminError(400, 'Des agents sont connectés à cette configuration. Suspendez-la, ou déconnectez-les d’abord.');
        rows(await db.from('mls_configs').delete().eq('id', id));
        await audit('Configuration MLS supprimée', config.name);
        break;
      }
      default: throw new AdminError(400, 'Action inconnue.');
    }
    return Response.json({ ok: true, message: 'Enregistré.' });

    /** Reads what the key gives access to. With OpenID, only an agent's sign-in can prove the key. */
    async function test(target: string): Promise<string> {
      const config = await loadConfig(db, target);
      const done = async (message: string, ok: boolean, more = {}) => {
        rows(await db.from('mls_configs').update({ test_message: message, tested_at: ok ? new Date().toISOString() : null, ...more }).eq('id', target));
        await audit(ok ? 'Test MLS réussi' : 'Test MLS échoué', config.name);
        return message;
      };
      try {
        if (config.mode === 'demo') {
          const capabilities = await adapterFor({ fetch: demoFetch(config), allow: async () => true }, config).capabilities('demo-access.test');
          return await done('Serveur de démonstration : réponse correcte. Aucun appel réel n’a été fait.', true, { capabilities });
        }
        const [linked] = rows<MlsConnection[]>(await db.from('mls_connections').select('*').eq('config_id', target).eq('status', 'active').limit(1));
        if (config.auth_method === 'token' || linked) {
          const capabilities = config.auth_method === 'token'
            ? await adapterFor(clientFor(db, config), config).capabilities(await readSecret(db, { config_id: target }, 'access_token'))
            : await callMls(db, { ...config, mode: 'live' }, linked, (adapter, token) => adapter.capabilities(token));
          return await done(`Accès confirmé par l’API${capabilities.mlsName ? ` (${capabilities.mlsName})` : ''}.`, true, { capabilities });
        }
        if (!config.client_id || !config.site_origin || !(await readSecret(db, { config_id: target }, 'client_secret'))) throw new MlsError('config', 'Identifiant, adresse de HAVEN ou secret manquant');
        // The published OpenID description proves that Flexmls answers, not that the key is accepted.
        const known = await clientFor(db, config).fetch('https://sparkplatform.com/.well-known/openid-configuration', { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
        if (!known.ok) throw new MlsError('unavailable', `HTTP ${known.status}`);
        return await done('Flexmls répond et la configuration est complète. La clé sera confirmée à la première connexion d’un agent.', true);
      } catch (error) {
        if (!(error instanceof MlsError)) throw error;
        return done(`${error.message}${error.detail ? ` (${error.detail})` : ''}`, false);
      }
    }
  } catch (error) {
    if (error instanceof MlsError) return Response.json({ error: `${error.message}${error.detail ? ` (${error.detail})` : ''}` }, { status: 400 });
    return errorResponse(error);
  }
}
export type AdminMls = { configs: MlsConfig[] };
