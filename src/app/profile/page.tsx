import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { createClient } from '../../lib/supabase/server';
import { createAdminClient } from '../../lib/supabase/admin';
import { Avatar } from '../../lib/ui/primitives';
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
    { label: 'Localisation', value: location, icon: 'home', href: '' },
    { label: 'Secteur d’activité', value: profile?.activity_zone || '', icon: 'grid', href: '' },
    { label: 'Licence immobilière', value: profile?.license || '', icon: 'shield', href: '' },
  ];
  const filled = details.filter((item) => item.value).length;

  return (
    <AppShell active="profile" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <div className="agent-profile-page">
        <div className="agent-profile-heading">
          <div>
            <p className="agent-profile-eyebrow">MON ESPACE / PROFIL</p>
            <h1>Mon profil</h1>
            <p className="muted">Votre identité professionnelle en un seul endroit.</p>
          </div>
          <Link className="btn primary" href="/account#settings-form"><Ico name="settings" sm /> Modifier mon profil</Link>
        </div>

        <section className="agent-profile-hero card" aria-label="Identité de l’agent">
          <div className="agent-profile-cover"><span>HAVEN <b>·</b> AGENT</span></div>
          <div className="agent-profile-hero-body">
            <div className="agent-profile-portrait"><Avatar name={name} photo={photo} big /></div>
            <div className="agent-profile-identity">
              <span className="agent-profile-status"><span /> Profil professionnel</span>
              <h2>{name}</h2>
              <p>{company}</p>
              {location && <p className="agent-profile-place"><Ico name="home" sm /> {location}</p>}
            </div>
            <div className="agent-profile-contact">
              {shell.user.email && <a className="btn" href={`mailto:${shell.user.email}`}><Ico name="mail" sm /> Envoyer un e-mail</a>}
              {profile?.phone && <a className="btn" href={`tel:${profile.phone.replace(/[^+\d]/g, '')}`}><Ico name="phone" sm /> Appeler</a>}
            </div>
          </div>
        </section>

        <div className="agent-profile-grid">
          <section className="card agent-profile-panel">
            <div className="agent-profile-panel-head"><div><p className="agent-profile-eyebrow">INFORMATIONS</p><h2>Coordonnées & activité</h2></div><Ico name="users" /></div>
            <div className="agent-profile-details">
              {details.map((item) => <div className="agent-profile-detail" key={item.label}>
                <span className="agent-profile-detail-icon"><Ico name={item.icon} sm /></span>
                <div><span className="muted small">{item.label}</span><strong>{item.value ? item.href ? <a href={item.href}>{item.value}</a> : item.value : <span className="agent-profile-empty">À compléter</span>}</strong></div>
              </div>)}
            </div>
          </section>
          <aside className="agent-profile-side">
            <section className="card agent-profile-panel">
              <p className="agent-profile-eyebrow">VOTRE PROFIL</p>
              <h2>Une présence soignée</h2>
              <p className="muted agent-profile-copy">Gardez vos coordonnées et votre secteur d’activité à jour pour retrouver les bonnes informations dans Haven.</p>
              <div className="agent-profile-progress"><span style={{ width: `${Math.round(filled / details.length * 100)}%` }} /></div>
              <p className="small muted">{filled} informations sur {details.length} renseignées</p>
              <Link href="/account#settings-form" className="agent-profile-text-link">Compléter mon profil <Ico name="arrow" sm /></Link>
            </section>
            <section className="card agent-profile-panel agent-profile-shortcuts">
              <p className="agent-profile-eyebrow">ACCÈS RAPIDE</p>
              <Link href="/account"><span><Ico name="settings" sm /> Paramètres du compte</span><Ico name="arrow" sm /></Link>
              <Link href="/website"><span><Ico name="globe" sm /> Mon site web</span><Ico name="arrow" sm /></Link>
            </section>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
