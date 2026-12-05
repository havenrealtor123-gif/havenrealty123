import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, Card, Empty } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { money } from '../../lib/ui/format';

export const metadata: Metadata = { title: 'Mon site web — Haven' };

type Pub = { id: string; address: string; city: string; price: number; transaction: string };

export default async function WebsitePage() {
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');

  const supabase = await createClient();

  const { data: memberships } = await supabase.from('tenant_members').select('tenant_id, role, tenants(name)');
  type Membership = { tenant_id: string; role: string; tenants: { name: string } | null };
  const tenants = (memberships ?? []) as unknown as Membership[];
  const space = tenants.find((m) => m.role === 'owner') ?? tenants[0];
  const vitrineHref = space ? `/vitrine/${space.tenant_id}` : null;

  const { data: pubData } = await supabase
    .from('properties')
    .select('id, address, city, price, transaction')
    .eq('published', true)
    .order('city');
  const published = (pubData ?? []) as Pub[];

  return (
    <AppShell active="website" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Mon site web"
        desc="Gérez votre vitrine publique et les annonces visibles en ligne."
        actions={
          vitrineHref ? (
            <a className="btn primary" href={vitrineHref} target="_blank" rel="noreferrer">
              <Ico name="external" />
              Voir mon site
            </a>
          ) : undefined
        }
      />

      <div className="grid two">
        <div className="stack">
          <Card title="Votre vitrine publique" sub={space?.tenants?.name ?? 'Mon espace'}>
            {vitrineHref ? (
              <>
                <div className="notice" style={{ marginBottom: 14 }}>
                  <Ico name="globe" sm /> Votre site public est en ligne et affiche vos annonces publiées.
                </div>
                <div className="form-field">
                  <label>Adresse de votre vitrine</label>
                  <input readOnly value={vitrineHref} />
                </div>
                <div style={{ marginTop: 12 }}>
                  <a className="btn block" href={vitrineHref} target="_blank" rel="noreferrer">
                    <Ico name="external" />
                    Ouvrir la vitrine
                  </a>
                </div>
              </>
            ) : (
              <p className="muted">Aucun espace associé à ce compte.</p>
            )}
          </Card>

          <Card title="Comment ça marche ?">
            <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--muted, #667)' }}>
              <li>Publiez un bien depuis la page Propriétés (bouton « Publier »).</li>
              <li>Seuls les biens au statut « Actif » ou « Sous contrat » peuvent être publiés.</li>
              <li>Les biens publiés apparaissent automatiquement sur votre vitrine.</li>
            </ul>
          </Card>
        </div>

        <div className="stack" style={{ alignContent: 'start' }}>
          <Card
            title="Annonces en ligne"
            sub={`${published.length} bien(s) publié(s)`}
            action={
              <Link className="btn ghost" href="/properties?published=true">
                Gérer
              </Link>
            }
          >
            {published.length === 0 ? (
              <Empty>Aucune annonce publiée pour l’instant.</Empty>
            ) : (
              published.map((p) => (
                <Link className="list-row" href={`/properties/${p.id}`} key={p.id}>
                  <span className="kpi-icon">
                    <Ico name="building" sm />
                  </span>
                  <div className="grow">
                    <div className="strong">{p.address}</div>
                    <div className="small muted">
                      {p.city} · {p.transaction}
                    </div>
                  </div>
                  <span className="strong mono">
                    {money(Number(p.price))}
                    {p.transaction === 'Location' ? ' /mois' : ''}
                  </span>
                </Link>
              ))
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
