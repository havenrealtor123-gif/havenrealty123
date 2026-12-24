import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { createAdminClient } from '../../lib/supabase/admin';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, Card, Badge, Empty } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { AutoSelect, ConfirmForm, SubmitButton } from '../../components/form-controls';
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
    logo_url: await imageUrl(profile.logo_url || ''),
  };

  const notifValues: NotifValues = {
    notif_leads: profile.notif_leads ?? true,
    notif_events: profile.notif_events ?? true,
    notif_tasks: profile.notif_tasks ?? true,
    notif_digest: profile.notif_digest ?? false,
    accent: brandValues.accent,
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

  const { data: tenantMls } = typeof activeWorkspace === 'string' ? await supabase.rpc('haven_feature', { flag: 'mls_connect', target: activeWorkspace }) : { data: false };
  const mls = tenantMls === true;

  const currentPlan = activeMembership?.tenants?.plan || 'Standard';
  const { data: planData } = await supabase.from('plans').select('price').eq('name', currentPlan).maybeSingle();

  return (
    <AppShell active="settings" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead title="Paramètres" desc="Personnalisez votre espace de travail et vos préférences." />

      <nav className="jump" aria-label="Sections des paramètres">
        {[['settings-form', 'user', 'Profil'], ['brand-form', 'image', 'Identité visuelle'], ['localisation', 'pin', 'Localisation'], ['notifications', 'bell', 'Notifications'], ['abonnement', 'shield', 'Abonnement'], ['securite', 'lock', 'Sécurité'], ['espaces', 'building', 'Espaces'], ...(mls ? [['integrations', 'globe', 'Intégrations']] : []), ...(owned ? [['collaborateurs', 'users', 'Collaborateurs']] : [])].map(([id, icon, label]) => (
          <a key={id} href={`#${id}`}>
            <Ico name={icon} sm /> {label}
          </a>
        ))}
      </nav>

      <div className="grid two">
        {/* ── Left column ── */}
        <div className="stack">
          <ProfileForm values={profileValues} />

          <BrandForm values={brandValues} />

          <Card
            id="localisation"
            title="Localisation professionnelle"
            sub="Utilisée par l’assistant IA pour adapter ses réponses juridiques, fiscales et ses simulations."
          >
            <JurisdictionForm values={jurisdiction} />
          </Card>

          {mls ? (
            <Card id="integrations" title="Intégrations" sub="Facultatif : HAVEN fonctionne sans aucune intégration.">
              <Link className="list-row link-row" href="/account/flexmls">
                <span className="kpi-icon"><Ico name="globe" sm /></span>
                <span className="grow"><strong>Flexmls</strong><span className="small muted" style={{ display: 'block' }}>Retrouvez vos annonces MLS dans votre CRM</span></span>
                <Ico name="chevron" sm />
              </Link>
            </Card>
          ) : null}
        </div>

        {/* ── Right column ── */}
        <div className="stack">
          <Card id="notifications" title="Notifications" sub="Vos préférences sont enregistrées, mais Haven n’envoie encore aucun message.">
            <NotificationsForm values={notifValues} />
          </Card>

          <section className="plan-card" id="abonnement">
            <h2>Abonnement</h2>
            <p className="plan-name">Offre {currentPlan}</p>
            {planData ? (
              <p>
                <span className="figure">{Number(planData.price).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $</span> par mois
              </p>
            ) : null}
            <p className="small">Tarif fixé par l’administrateur Haven, facturation suivie à la main. Contactez-le pour changer d’offre.</p>
          </section>

          <Card id="securite" title="Sécurité du compte" sub="Changez votre mot de passe ou fermez votre session.">
            <ChangePasswordForm />
            <hr className="divider" />
            <form action={signout}>
              <SubmitButton icon="logout" className="btn danger block" pendingLabel="Déconnexion…">Se déconnecter</SubmitButton>
            </form>
          </Card>

          <Card id="espaces" title="Mes espaces">
            {tenants.length === 0 ? (
              <Empty>Aucun espace associé à ce compte.</Empty>
            ) : (
              tenants.map((m) => (
                <div className="list-row space-row" key={m.tenant_id}>
                  <div className="grow">
                    <div className="strong">{m.tenants?.name ?? '—'}</div>
                    <div className="small muted">
                      {ROLE_LABEL[m.role] ?? m.role}
                      {m.tenants?.plan ? ` · offre ${m.tenants.plan}` : ''}
                    </div>
                  </div>
                  {m.tenant_id === activeWorkspace ? (
                    <Badge tone="green">Espace actif</Badge>
                  ) : (
                    <form action={selectWorkspace}>
                      <input type="hidden" name="tenantId" value={m.tenant_id} />
                      <SubmitButton className="btn small-btn" pendingLabel="Ouverture…">Ouvrir</SubmitButton>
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
            <Card id="collaborateurs" title="Collaborateurs" sub={`Ils ont accès à l’espace « ${owned.tenants?.name ?? 'Mon espace'} ». Chacun doit déjà avoir un compte Haven avec le même e-mail.`}>
              {members.map((m) => (
                <div className="list-row member-row" key={m.user_id}>
                  <span className="grow">{m.email}</span>
                  {m.role === 'owner' ? (
                    <Badge tone="gray">{ROLE_LABEL.owner}</Badge>
                  ) : (
                    <div className="inline">
                      <AutoSelect
                        action={setMemberRole}
                        fields={{ tenantId: owned.tenant_id, member: m.user_id }}
                        name="role"
                        value={m.role}
                        options={[{ value: 'editor', label: 'Éditeur' }, { value: 'viewer', label: 'Lecteur' }]}
                        label={`Rôle de ${m.email}`}
                      />
                      <ConfirmForm
                        action={removeMember}
                        fields={{ tenantId: owned.tenant_id, member: m.user_id }}
                        className="icon-btn danger"
                        ariaLabel={`Retirer ${m.email}`}
                        title="Retirer ce collaborateur ?"
                        text={`${m.email} n’aura plus accès à cet espace. Son compte Haven n’est pas supprimé.`}
                        confirmLabel="Retirer l’accès"
                      />
                    </div>
                  )}
                </div>
              ))}
              <div className="member-new">
                <AddMemberForm tenantId={owned.tenant_id} />
              </div>
            </Card>
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}
