import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { Nav } from '../../components/nav';
import { signout } from '../auth/actions';
import { removeMember, setMemberRole } from './members-actions';
import { AddMemberForm } from './add-member-form';
import { ChangePasswordForm } from './change-password-form';
import { JurisdictionForm, type JurisdictionValues } from './jurisdiction-form';
import { STAGES } from '../leads/constants';
import { INQUIRY_STATUSES } from '../inquiries/constants';

const ROLE_LABEL: Record<string, string> = { owner: 'Propriétaire', editor: 'Éditeur', viewer: 'Lecteur' };

const PROP_STATUSES = ['Actif', 'Sous contrat', 'Brouillon', 'Vendu', 'Loué', 'Archivé'];

export const metadata: Metadata = { title: 'Mon compte — Haven' };

/** A compact horizontal bar chart. Values are always shown as numbers, so the
 * chart never relies on colour alone to convey meaning. */
function Bars({ data, color }: { data: { label: string; value: number }[]; color: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {data.map((d) => (
        <div
          key={d.label}
          style={{ display: 'grid', gridTemplateColumns: '96px 1fr 28px', gap: 8, alignItems: 'center' }}
        >
          <span style={{ fontSize: 13, color: '#555' }}>{d.label}</span>
          <span style={{ background: '#f0f0f0', borderRadius: 4, height: 14, overflow: 'hidden' }}>
            <span
              style={{ display: 'block', width: `${(d.value / max) * 100}%`, background: color, height: '100%' }}
            />
          </span>
          <span style={{ fontSize: 13, textAlign: 'right' }}>{d.value}</span>
        </div>
      ))}
    </div>
  );
}

/** Tally rows by a key against a fixed, ordered set of buckets. */
function tally(rows: Record<string, string>[], key: string, keys: string[]) {
  const counts = new Map(keys.map((k) => [k, 0]));
  for (const r of rows) {
    const v = r[key];
    if (counts.has(v)) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return keys.map((k) => ({ label: k, value: counts.get(k) ?? 0 }));
}

/** Monday 00:00 of the week containing `d`. */
function startOfWeek(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

/**
 * Protected page. The auth check runs here, next to the data, rather than in a
 * layout (layouts don't re-render on every navigation). An unauthenticated
 * visitor is redirected to the login page.
 */
export default async function AccountPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/auth/login');
  }

  // The agent's own location profile (RLS self-only). Empty defaults when unset.
  const { data: profileData } = await supabase
    .from('agent_profiles')
    .select('country, region, city, county, activity_zone, currency, language, tax_system, local_rules, licenses')
    .eq('user_id', user.id)
    .maybeSingle();
  const jurisdiction: JurisdictionValues = {
    country: '',
    region: '',
    city: '',
    county: '',
    activity_zone: '',
    currency: '',
    language: 'fr',
    tax_system: '',
    local_rules: '',
    licenses: '',
    ...((profileData ?? {}) as Partial<JurisdictionValues>),
  };

  // The user's tenants, visible only through their membership (RLS).
  const { data: memberships } = await supabase
    .from('tenant_members')
    .select('tenant_id, role, tenants(name, plan)');

  // A tenant_members row embeds its tenant (to-one). Without generated DB types
  // supabase-js widens the embed to an array, so cast through `unknown`.
  type Membership = { tenant_id: string; role: string; tenants: { name: string; plan: string } | null };
  const tenants = (memberships ?? []) as unknown as Membership[];

  // Collaborator management targets the (first) tenant the user owns.
  const owned = tenants.find((m) => m.role === 'owner');
  type Member = { user_id: string; email: string; role: string };
  let members: Member[] = [];
  if (owned) {
    const { data: memberData } = await supabase.rpc('haven_members', { target: owned.tenant_id });
    members = (memberData ?? []) as Member[];
  }

  // Dashboard counters. `head: true` with an exact count returns the number of
  // rows without fetching them; RLS keeps each count scoped to the user's tenant.
  const nowIso = new Date().toISOString();
  const [propsRes, pubRes, leadsRes, tasksRes, apptRes, inqRes, newInqRes] = await Promise.all([
    supabase.from('properties').select('*', { count: 'exact', head: true }),
    supabase.from('properties').select('*', { count: 'exact', head: true }).eq('published', true),
    supabase.from('leads').select('*', { count: 'exact', head: true }),
    supabase.from('tasks').select('*', { count: 'exact', head: true }).eq('done', false),
    supabase
      .from('appointments')
      .select('*', { count: 'exact', head: true })
      .gte('starts_at', nowIso)
      .eq('done', false),
    supabase.from('inquiries').select('*', { count: 'exact', head: true }),
    supabase.from('inquiries').select('*', { count: 'exact', head: true }).eq('status', 'Nouvelle'),
  ]);

  const cards = [
    { href: '/properties', label: 'Propriétés', value: propsRes.count ?? 0, sub: `${pubRes.count ?? 0} publiées` },
    { href: '/leads', label: 'Leads', value: leadsRes.count ?? 0, sub: '' },
    { href: '/tasks?status=open', label: 'Tâches à faire', value: tasksRes.count ?? 0, sub: '' },
    { href: '/appointments?when=upcoming&status=open', label: 'RDV à venir', value: apptRes.count ?? 0, sub: '' },
    {
      href: '/inquiries?status=Nouvelle',
      label: 'Demandes',
      value: inqRes.count ?? 0,
      sub: (newInqRes.count ?? 0) > 0 ? `${newInqRes.count} nouvelle${(newInqRes.count ?? 0) > 1 ? 's' : ''}` : '',
    },
  ];

  // Statistics panel. Volumes are small, so fetch the relevant columns (scoped
  // to the tenant by RLS) and tally in JS rather than with multiple count calls.
  const [stageRows, statusRows, inqRows] = await Promise.all([
    supabase.from('leads').select('stage'),
    supabase.from('properties').select('status'),
    supabase.from('inquiries').select('created_at, status'),
  ]);

  const leadsByStage = tally((stageRows.data ?? []) as Record<string, string>[], 'stage', STAGES);
  const propsByStatus = tally((statusRows.data ?? []) as Record<string, string>[], 'status', PROP_STATUSES);
  const inqByStatus = tally((inqRows.data ?? []) as Record<string, string>[], 'status', INQUIRY_STATUSES);

  // Inquiries over the last 8 weeks (bucketed by ISO week start).
  const WEEKS = 8;
  const thisWeek = startOfWeek(new Date());
  const weekBuckets = Array.from({ length: WEEKS }, (_, i) => {
    const start = new Date(thisWeek);
    start.setDate(start.getDate() - (WEEKS - 1 - i) * 7);
    return { start, value: 0 };
  });
  for (const r of (inqRows.data ?? []) as { created_at: string }[]) {
    const t = startOfWeek(new Date(r.created_at)).getTime();
    const b = weekBuckets.find((w) => w.start.getTime() === t);
    if (b) b.value += 1;
  }
  const inqByWeek = weekBuckets.map((b) => ({
    label: b.start.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }),
    value: b.value,
  }));

  const card: React.CSSProperties = {
    display: 'block',
    textDecoration: 'none',
    color: 'inherit',
    border: '1px solid #e5e5e5',
    borderRadius: 8,
    padding: 16,
  };
  const statBox: React.CSSProperties = { border: '1px solid #e5e5e5', borderRadius: 8, padding: 16 };
  const statTitle: React.CSSProperties = { margin: '0 0 10px', fontSize: 14, fontWeight: 600 };

  return (
    <main style={{ maxWidth: 640, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <h1 style={{ marginTop: 0 }}>Mon compte</h1>
      <p>
        Connecté en tant que <strong>{user.email}</strong>.
      </p>

      <h2 style={{ fontSize: 18 }}>Tableau de bord</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 12 }}>
        {cards.map((c) => (
          <Link key={c.href} href={c.href} style={card}>
            <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1 }}>{c.value}</div>
            <div style={{ marginTop: 6, color: '#555' }}>{c.label}</div>
            {c.sub ? <div style={{ marginTop: 2, fontSize: 13, color: '#888' }}>{c.sub}</div> : null}
          </Link>
        ))}
      </div>

      <h2 style={{ fontSize: 18 }}>Statistiques</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
        <div style={statBox}>
          <h3 style={statTitle}>Leads par étape</h3>
          <Bars data={leadsByStage} color="#2563eb" />
        </div>
        <div style={statBox}>
          <h3 style={statTitle}>Biens par statut</h3>
          <Bars data={propsByStatus} color="#7c3aed" />
        </div>
        <div style={statBox}>
          <h3 style={statTitle}>Demandes par statut</h3>
          <Bars data={inqByStatus} color="#059669" />
        </div>
        <div style={statBox}>
          <h3 style={statTitle}>Demandes · 8 dernières semaines</h3>
          <Bars data={inqByWeek} color="#b7791f" />
        </div>
      </div>

      <h2 style={{ fontSize: 18 }}>Mes espaces</h2>
      {tenants.length === 0 ? (
        <p>Aucun espace associé à ce compte.</p>
      ) : (
        <ul style={{ paddingLeft: 18 }}>
          {tenants.map((m, i) => (
            <li key={i}>
              <strong>{m.tenants?.name ?? '—'}</strong> — rôle {m.role}
              {m.tenants?.plan ? ` · plan ${m.tenants.plan}` : ''}
              {' · '}
              <Link href={`/vitrine/${m.tenant_id}`}>Vitrine publique</Link>
            </li>
          ))}
        </ul>
      )}

      {owned ? (
        <>
          <h2 style={{ fontSize: 18 }}>Collaborateurs · {owned.tenants?.name ?? 'Mon espace'}</h2>
          <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 12px' }}>
            {members.map((m) => (
              <li
                key={m.user_id}
                style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #eee' }}
              >
                <span style={{ flex: 1 }}>{m.email}</span>
                {m.role === 'owner' ? (
                  <span style={{ color: '#555' }}>{ROLE_LABEL.owner}</span>
                ) : (
                  <>
                    <form action={setMemberRole} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      <input type="hidden" name="tenantId" value={owned.tenant_id} />
                      <input type="hidden" name="member" value={m.user_id} />
                      <select name="role" defaultValue={m.role} style={{ padding: 4 }}>
                        <option value="editor">Éditeur</option>
                        <option value="viewer">Lecteur</option>
                      </select>
                      <button type="submit" style={{ padding: '4px 8px', cursor: 'pointer' }}>
                        Modifier
                      </button>
                    </form>
                    <form action={removeMember}>
                      <input type="hidden" name="tenantId" value={owned.tenant_id} />
                      <input type="hidden" name="member" value={m.user_id} />
                      <button type="submit" style={{ padding: '4px 8px', cursor: 'pointer', color: '#c0262d' }}>
                        Retirer
                      </button>
                    </form>
                  </>
                )}
              </li>
            ))}
          </ul>
          <AddMemberForm tenantId={owned.tenant_id} />
          <p style={{ fontSize: 13, color: '#888', marginTop: 8 }}>
            Le collaborateur doit déjà avoir un compte Haven (même email).
          </p>
        </>
      ) : null}

      <h2 style={{ fontSize: 18 }}>Localisation professionnelle</h2>
      <p style={{ marginTop: 0, color: '#555', fontSize: 14 }}>
        Renseignez votre juridiction : l’assistant IA l’utilise pour adapter ses réponses juridiques, fiscales, de
        marché et ses simulations à votre pays, région et ville.
      </p>
      <JurisdictionForm values={jurisdiction} />

      <h2 style={{ fontSize: 18 }}>Mot de passe</h2>
      <ChangePasswordForm />

      <form action={signout} style={{ marginTop: 24 }}>
        <button type="submit" style={{ padding: 10 }}>
          Se déconnecter
        </button>
      </form>
    </main>
  );
}
