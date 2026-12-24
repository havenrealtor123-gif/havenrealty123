import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { createClient } from '../../lib/supabase/server';
import { createAdminClient } from '../../lib/supabase/admin';
import { Avatar, Badge, PageHead } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';

export const metadata: Metadata = { title: 'Mon profil — Haven' };

export default async function ProfilePage() {
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');

  const supabase = await createClient();
  const { data: profile } = await supabase.from('agent_profiles').select('display_name,phone,company_name,city,region,country,activity_zone,license,photo_url').eq('user_id', shell.user.id).maybeSingle();
  const name = profile?.display_name || shell.displayName;
  const company = profile?.company_name || shell.company;
  const location = [profile?.city, profile?.region, profile?.country].filter(Boolean).join(', ');
  let photo = '';
  if (profile?.photo_url) {
    photo = profile.photo_url.startsWith('https://')
      ? profile.photo_url
      : (await createAdminClient().storage.from('haven-media').createSignedUrl(profile.photo_url, 3600)).data?.signedUrl ?? '';
  }

  const details = [
    { label: 'Adresse e-mail', value: shell.user.email || '', icon: 'mail', href: shell.user.email ? `mailto:${shell.user.email}` : '' },
    { label: 'Téléphone', value: profile?.phone || '', icon: 'phone', href: profile?.phone ? `tel:${profile.phone.replace(/[^+\d]/g, '')}` : '' },
    { label: 'Agence', value: company, icon: 'building', href: '' },
    { label: 'Localisation', value: location, icon: 'pin', href: '' },
    { label: 'Secteur d’activité', value: profile?.activity_zone || '', icon: 'grid', href: '' },
    { label: 'Licence immobilière', value: profile?.license || '', icon: 'shield', href: '' },
  ];
  const filled = details.filter((item) => item.value).length;

  return (
    <AppShell active="profile" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Mon profil"
        desc="Votre identité professionnelle en un seul endroit."
        actions={<Link className="btn primary" href="/account#settings-form"><Ico name="edit" /> Modifier mon profil</Link>}
      />
      <div className="agent-profile-page">
        <section className="agent-profile-hero card" aria-label="Identité de l’agent">
          <div className="agent-profile-cover" />
          <div className="agent-profile-hero-body">
            <div className="agent-profile-portrait"><Avatar name={name} photo={photo} big /></div>
            <div className="agent-profile-identity">
              <Badge tone="green">Profil professionnel</Badge>
              <h2>{name}</h2>
              <p>{company}</p>
              {location && <p className="agent-profile-place"><Ico name="pin" sm /> {location}</p>}
            </div>
            <div className="agent-profile-contact">
              {shell.user.email && <a className="btn" href={`mailto:${shell.user.email}`}><Ico name="mail" sm /> Envoyer un e-mail</a>}
              {profile?.phone && <a className="btn" href={`tel:${profile.phone.replace(/[^+\d]/g, '')}`}><Ico name="phone" sm /> Appeler</a>}
            </div>
          </div>
        </section>

        <div className="agent-profile-grid">
          <section className="card agent-profile-panel">
            <div className="agent-profile-panel-head"><h2>Coordonnées et activité</h2></div>
            <div className="agent-profile-details">
              {details.map((item) => <div className="agent-profile-detail" key={item.label}>
                <span className="agent-profile-detail-icon"><Ico name={item.icon} sm /></span>
                <div><span className="muted small">{item.label}</span><strong>{item.value ? item.href ? <a href={item.href}>{item.value}</a> : item.value : <span className="agent-profile-empty">À compléter</span>}</strong></div>
              </div>)}
            </div>
          </section>
          <aside className="agent-profile-side">
            <section className="card agent-profile-panel">
              <h2>{filled === details.length ? 'Profil complet' : 'Profil à compléter'}</h2>
              <p className="muted agent-profile-copy">Gardez vos coordonnées et votre secteur d’activité à jour pour retrouver les bonnes informations dans Haven.</p>
              <div className="progress" aria-hidden="true"><i style={{ width: `${Math.round(filled / details.length * 100)}%` }} /></div>
              <p className="small muted">{filled} information{filled > 1 ? 's' : ''} sur {details.length}</p>
              <Link href="/account#settings-form" className="agent-profile-text-link">{filled === details.length ? 'Mettre à jour mon profil' : 'Compléter mon profil'} <Ico name="arrow" sm /></Link>
            </section>
            <section className="card agent-profile-panel agent-profile-shortcuts">
              <h2>Accès rapide</h2>
              <Link href="/account"><span><Ico name="settings" sm /> Paramètres du compte</span><Ico name="arrow" sm /></Link>
              <Link href="/website"><span><Ico name="globe" sm /> Mon site web</span><Ico name="arrow" sm /></Link>
            </section>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
