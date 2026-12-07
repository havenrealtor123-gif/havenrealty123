import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { createAdminClient } from '../../lib/supabase/admin';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, Card, Avatar } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { signout } from '../auth/actions';
import { removeMember, setMemberRole } from './members-actions';
import { AddMemberForm } from './add-member-form';
import { ChangePasswordForm } from './change-password-form';
import { JurisdictionForm, type JurisdictionValues } from './jurisdiction-form';
import { ProfileForm, type ProfileValues } from './profile-form';
import { BrandForm, type BrandValues } from './brand-form';
import { NotificationsForm, type NotifValues } from './notifications-form';
import { selectWorkspace } from './workspace-actions';

export const metadata: Metadata = { title: 'Paramètres — Haven' };

const ROLE_LABEL: Record<string, string> = { owner: 'Propriétaire', editor: 'Éditeur', viewer: 'Lecteur' };

export default async function AccountPage() {
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  const user = shell.user;

  const supabase = await createClient();

  const { data: profileData } = await supabase
    .from('agent_profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  const profile = profileData ?? {};
  const media = createAdminClient().storage.from('haven-media');
  const imageUrl = async (path: string) => {
    if (!path) return '';
    if (path.startsWith('https://')) return path;
    const signed = await media.createSignedUrl(path, 3600);
    return signed.data?.signedUrl ?? '';
  };
  const { data: ownerMembership } = await supabase.from('tenant_members').select('tenants(name,company,city)').eq('role', 'owner').limit(1).maybeSingle();
  const ownerTenant = ownerMembership?.tenants as unknown as { name?: string; company?: string; city?: string } | null;

  const profileValues: ProfileValues = {
    display_name: ownerTenant?.name || profile.display_name || shell.displayName,
    email: user.email ?? '',
    phone: profile.phone || '',
    company_name: ownerTenant?.company || profile.company_name || shell.company,
    city: ownerTenant?.city || profile.city || '',
    license: profile.license || '',
    photo_url: await imageUrl(profile.photo_url || ''),
  };

  const brandValues: BrandValues = {
    accent: profile.accent || '#3568e8',
    theme: profile.theme || 'light',
    logo_url: await imageUrl(profile.logo_url || ''),
  };

  const notifValues: NotifValues = {
    notif_leads: profile.notif_leads ?? true,
    notif_events: profile.notif_events ?? true,
    notif_tasks: profile.notif_tasks ?? true,
    notif_digest: profile.notif_digest ?? false,
    accent: brandValues.accent,
    theme: brandValues.theme,
  };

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

  const { data: activeWorkspace } = await supabase.rpc('haven_active_workspace');
  const { data: memberships } = await createAdminClient().from('tenant_members')
    .select('tenant_id, role, tenants(name, plan, active)')
    .eq('user_id', user.id);
  type Membership = { tenant_id: string; role: string; tenants: { name: string; plan: string; active: boolean } | null };
  const tenants = ((memberships ?? []) as unknown as Membership[]).filter((m) => m.tenants?.active);

  const activeMembership = tenants.find((m) => m.tenant_id === activeWorkspace);
  const owned = activeMembership?.role === 'owner' ? activeMembership : null;
  type Member = { user_id: string; email: string; role: string };
  let members: Member[] = [];
  if (owned) {
    const { data: memberData } = await supabase.rpc('haven_members', { target: owned.tenant_id });
    members = (memberData ?? []) as Member[];
  }

  const currentPlan = activeMembership?.tenants?.plan || 'Standard';
  const { data: planData } = await supabase.from('plans').select('price').eq('name', currentPlan).maybeSingle();

  return (
    <AppShell active="settings" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead title="Paramètres" desc="Personnalisez votre espace de travail et vos préférences." />

      <div className="grid two">
        {/* ── Left column ── */}
        <div className="stack">
          <ProfileForm values={profileValues} />

          <BrandForm values={brandValues} />

          <Card
            title="Localisation professionnelle"
            sub="Utilisée par l'assistant IA pour adapter ses réponses juridiques, fiscales et ses simulations."
          >
            <JurisdictionForm values={jurisdiction} />
          </Card>
        </div>

        {/* ── Right column ── */}
        <div className="stack" style={{ alignContent: 'start' }}>
          <Card title="Notifications" sub="Préférences locales, aucun envoi réel">
            <NotificationsForm values={notifValues} />
          </Card>

          <Card title="Abonnement">
            <div className="notice">
              <Ico name="shield" sm /> Plan {currentPlan}
            </div>
            <div style={{ fontSize: 27, fontWeight: 720, margin: '12px 0' }}>
              {planData ? `$${Number(planData.price).toFixed(2)}` : '—'}{' '}
              <span className="small muted">/ mois · tarif configuré par Haven Admin</span>
            </div>
            <p className="small muted" style={{ marginBottom: 13 }}>
              La facturation est suivie manuellement dans Haven Admin.
            </p>
            <p className="small muted">Contactez l’administrateur Haven pour changer d’offre.</p>
          </Card>

          <Card title="Sécurité du compte">
            <div className="list-row">
              <span className="kpi-icon">
                <Ico name="lock" sm />
              </span>
              <div className="grow">
                <strong>Mot de passe</strong>
                <p className="small muted" style={{ margin: 0 }}>
                  Compte Supabase sécurisé
                </p>
              </div>
            </div>
            <div style={{ padding: '12px 0' }}>
              <ChangePasswordForm />
            </div>
            <p className="small muted" style={{ margin: '10px 0' }}>
              Votre session est gérée par Supabase Auth.
            </p>
            <form action={signout}>
              <button type="submit" className="btn danger block">
                <Ico name="logout" sm /> Se déconnecter
              </button>
            </form>
          </Card>

          <Card title="Mes espaces">
            {tenants.length === 0 ? (
              <p className="muted">Aucun espace associé à ce compte.</p>
            ) : (
              tenants.map((m, i) => (
                <div className="list-row" key={i}>
                  <div className="grow">
                    <div className="strong">{m.tenants?.name ?? '—'}</div>
                    <div className="small muted">
                      Rôle {ROLE_LABEL[m.role] ?? m.role}
                      {m.tenants?.plan ? ` · plan ${m.tenants.plan}` : ''}
                    </div>
                  </div>
                  {m.tenant_id === activeWorkspace ? (
                    <span className="small muted">Espace actif</span>
                  ) : (
                    <form action={selectWorkspace}>
                      <input type="hidden" name="tenantId" value={m.tenant_id} />
                      <button className="btn ghost" type="submit">Ouvrir</button>
                    </form>
                  )}
                  <Link className="btn ghost" href={`/vitrine/${m.tenant_id}`}>
                    <Ico name="external" sm />
                    Vitrine
                  </Link>
                </div>
              ))
            )}
          </Card>

          {owned ? (
            <Card title={`Collaborateurs · ${owned.tenants?.name ?? 'Mon espace'}`} sub="Le collaborateur doit déjà avoir un compte Haven (même email).">
              {members.map((m) => (
                <div className="list-row" key={m.user_id}>
                  <span className="grow">{m.email}</span>
                  {m.role === 'owner' ? (
                    <span className="muted small">{ROLE_LABEL.owner}</span>
                  ) : (
                    <div className="inline">
                      <form action={setMemberRole} className="inline">
                        <input type="hidden" name="tenantId" value={owned.tenant_id} />
                        <input type="hidden" name="member" value={m.user_id} />
                        <select name="role" defaultValue={m.role} aria-label="Rôle">
                          <option value="editor">Éditeur</option>
                          <option value="viewer">Lecteur</option>
                        </select>
                        <button type="submit" className="btn ghost">
                          OK
                        </button>
                      </form>
                      <form action={removeMember}>
                        <input type="hidden" name="tenantId" value={owned.tenant_id} />
                        <input type="hidden" name="member" value={m.user_id} />
                        <button type="submit" className="btn ghost danger" title="Retirer" aria-label="Retirer">
                          <Ico name="trash" sm />
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              ))}
              <div style={{ marginTop: 12 }}>
                <AddMemberForm tenantId={owned.tenant_id} />
              </div>
            </Card>
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}
