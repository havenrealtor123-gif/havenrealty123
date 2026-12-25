import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '../../../components/app-shell';
import { SubmitButton } from '../../../components/form-controls';
import { getAgentMls } from '../../../lib/mls/agent';
import { rows } from '../../../lib/mls/server';
import type { NormalizedListing } from '../../../lib/mls/types';
import { relativeTime } from '../../../lib/ui/format';
import { Empty, PageHead } from '../../../lib/ui/primitives';
import { getShellData } from '../../../lib/ui/shell-data';
import { forgetListing } from '../mls/actions';
import { MlsCard, MlsTabs } from '../mls/ui';

export const metadata: Metadata = { title: 'Annonces suivies — Haven' };

export default async function SavedListingsPage() {
  const [shell, agent] = await Promise.all([getShellData(), getAgentMls()]);
  if (!shell || !agent) redirect('/auth/login');
  if (!agent.features.mls_explorer || !agent.links.length) redirect('/properties');
  const links = rows<{ listing_id: string; note: string }[]>(await agent.db.from('agent_mls_listings').select('listing_id, note').eq('tenant_id', agent.tenant).eq('user_id', agent.userId).order('created_at', { ascending: false }).limit(200));
  const list = links.length ? rows<{ id: string; config_id: string; data: NormalizedListing | null; fetched_at: string; expires_at: string | null }[]>(await agent.db.from('mls_listings').select('id, config_id, data, fetched_at, expires_at').in('id', links.map((l) => l.listing_id))) : [];
  return (
    <AppShell active="properties" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead title="Annonces suivies" desc="Des annonces d’autres agences que vous gardez à l’œil. Elles ne comptent pas dans vos biens et ne sont jamais publiées sur votre site." />
      <MlsTabs agent={agent} tab="saved" />
      <section className="card">
        {!links.length ? <Empty action={<Link className="btn primary" href="/properties/mls">Rechercher dans le MLS</Link>}>Vous ne suivez aucune annonce.</Empty> : (
          <div className="property-grid">
            {links.map(({ listing_id: id, note }) => {
              const row = list.find((l) => l.id === id);
              const forget = agent.canEdit ? <form action={forgetListing}><input type="hidden" name="id" value={id} /><SubmitButton className="btn ghost" icon="x">Ne plus suivre</SubmitButton></form> : null;
              const fresh = row?.data && row.expires_at && Date.parse(row.expires_at) > Date.now();
              return fresh ? (
                <MlsCard key={id} l={row.data!} locale={agent.locale} currency={agent.links.find((x) => x.config.id === row.config_id)?.config.currency ?? agent.locale.currency} demo={agent.links.find((x) => x.config.id === row.config_id)?.config.mode === 'demo'}>
                  {note ? <p className="small" style={{ whiteSpace: 'pre-wrap' }}>{note}</p> : null}
                  <p className="tiny muted">Vérifiée {relativeTime(row.fetched_at).toLowerCase()}</p>{forget}
                </MlsCard>
              ) : <article className="card pad" key={id}><strong>Annonce indisponible</strong><p className="small muted" style={{ margin: '8px 0' }}>Retirée du MLS, ou en attente de la prochaine synchronisation.</p>{note ? <p className="small">{note}</p> : null}{forget}</article>;
            })}
          </div>
        )}
      </section>
    </AppShell>
  );
}
