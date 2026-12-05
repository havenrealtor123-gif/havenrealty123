import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, Card, Avatar } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { signout } from '../auth/actions';
import { removeMember, setMemberRole } from './members-actions';
import { AddMemberForm } from './add-member-form';
import { ChangePasswordForm } from './change-password-form';
import { JurisdictionForm, type JurisdictionValues } from './jurisdiction-form';

export const metadata: Metadata = { title: 'Paramètres — Haven' };

const ROLE_LABEL: Record<string, string> = { owner: 'Propriétaire', editor: 'Éditeur', viewer: 'Lecteur' };

export default async function AccountPage() {
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  const user = shell.user;

  const supabase = await createClient();

  // Agent location profile (RLS self-only).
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

  const { data: memberships } = await supabase.from('tenant_members').select('tenant_id, role, tenants(name, plan)');
  type Membership = { tenant_id: string; role: string; tenants: { name: string; plan: string } | null };
  const tenants = (memberships ?? []) as unknown as Membership[];

  const owned = tenants.find((m) => m.role === 'owner');
  type Member = { user_id: string; email: string; role: string };
  let members: Member[] = [];
  if (owned) {
    const { data: memberData } = await supabase.rpc('haven_members', { target: owned.tenant_id });
    members = (memberData ?? []) as Member[];
  }

  return (
    <AppShell active="settings" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead title="Paramètres" desc="Personnalisez votre espace de travail et vos préférences." />

      <div className="grid two">
        <div className="stack">
          <Card title="Profil agent" sub="Compte personnel">
            <div className="profile-top" style={{ marginBottom: 6 }}>
              <Avatar name={shell.displayName} big />
              <div className="grow">
                <h2 style={{ margin: 0 }}>{shell.displayName}</h2>
                <p className="small muted" style={{ margin: 0 }}>
                  {user.email}
                </p>
              </div>
            </div>
          </Card>

          <Card
            title="Localisation professionnelle"
            sub="Utilisée par l’assistant IA pour adapter ses réponses juridiques, fiscales et ses simulations."
          >
            <JurisdictionForm values={jurisdiction} />
          </Card>

          <Card title="Mot de passe">
            <ChangePasswordForm />
          </Card>
        </div>

        <div className="stack" style={{ alignContent: 'start' }}>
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

          <Card title="Session">
            <p className="muted small" style={{ marginTop: 0 }}>
              Déconnectez-vous de votre espace Haven sur cet appareil.
            </p>
            <form action={signout}>
              <button type="submit" className="btn danger block">
                <Ico name="logout" />
                Se déconnecter
              </button>
            </form>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
