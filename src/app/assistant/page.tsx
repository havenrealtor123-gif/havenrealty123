import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, Card, Avatar, Empty } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { getAgentContext } from '../../lib/ai/context';
import { AssistantChat, type PickerItem } from './chat';
import { AssistantTools, type ToolLead, type ToolProperty } from './generators';
import { hiddenIds } from '../../lib/ai/tools';

export const metadata: Metadata = { title: 'Assistant IA — Haven' };

/**
 * Assistant page, dressed in the shared Haven shell but keeping the real
 * Claude-backed chat and its RLS-scoped lead/property pickers.
 */
export default async function AssistantPage({ searchParams }: PageProps<'/assistant'>) {
  const { lead: leadParam, property: propertyParam } = await searchParams;

  const shell = await getShellData();
  if (!shell) redirect('/auth/login');

  const resolved = await getAgentContext();
  if (!resolved.ok) {
    if (resolved.error === 'auth') redirect('/auth/login');
    return (
      <AppShell active="ai-assistant" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
        <PageHead title="Assistant IA" desc="Votre copilote immobilier." />
        <section className="card pad">
          <p>Aucun espace de travail n’est associé à ce compte, l’assistant n’a donc aucune donnée à analyser.</p>
          <p>
            <Link className="text-link" href="/account">
              Voir mon compte
            </Link>
          </p>
        </section>
      </AppShell>
    );
  }
  const ctx = resolved.context;

  const [leadsRes, propsRes] = await Promise.all([
    ctx.supabase.from('leads').select('id, name, email, stage, score').order('name').limit(100),
    ctx.supabase.from('properties').select('id, address, city').not('id', 'like', hiddenIds(ctx)).order('city').limit(100),
  ]);

  const leadRows = (leadsRes.data ?? []) as { id: string; name: string; email: string; stage: string; score: number }[];
  const propRows = (propsRes.data ?? []) as { id: string; address: string; city: string }[];

  const leads: PickerItem[] = leadRows.map((l) => ({ type: 'lead', id: l.id, label: l.name, hint: l.email }));
  const properties: PickerItem[] = propRows.map((p) => ({ type: 'property', id: p.id, label: p.address, hint: p.city }));

  // Data for the feature cards.
  const toolLeads: ToolLead[] = leadRows.map((l) => ({ id: l.id, name: l.name, stage: l.stage }));
  const toolProperties: ToolProperty[] = propRows.map((p) => ({ id: p.id, address: p.address }));
  const topLeads = leadRows
    .filter((l) => l.stage !== 'Gagné' && l.stage !== 'Perdu')
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  const leadId = Array.isArray(leadParam) ? leadParam[0] : leadParam ?? '';
  const propertyId = Array.isArray(propertyParam) ? propertyParam[0] : propertyParam ?? '';
  const preset = [...leads.filter((l) => l.id === leadId), ...properties.filter((p) => p.id === propertyId)];

  const configured = Boolean(process.env.ANTHROPIC_API_KEY);
  const roleLabel = ctx.role === 'owner' ? 'propriétaire' : ctx.role === 'editor' ? 'éditeur' : 'lecteur';

  return (
    <AppShell active="ai-assistant" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Assistant IA"
        desc={
          <>
            Connecté à vos données Haven · espace <strong>{ctx.tenantName}</strong> · rôle {roleLabel}
          </>
        }
        actions={<span className={`badge ${configured ? 'green' : 'gray'}`}>{configured ? 'IA en direct' : 'IA non configurée'}</span>}
      />

      <section className="card ai-hero">
        <div>
          <h2>Moins d’administratif. Plus de relations.</h2>
          <p>Posez vos questions, résumez un prospect, préparez une relance — à partir de vos vraies données.</p>
        </div>
        <Ico name="spark" />
      </section>

      {configured ? null : (
        <div className="notice ai-off">
          <Ico name="shield" sm />
          <span>
            L’assistant n’est pas configuré : ajoutez <code>ANTHROPIC_API_KEY</code> aux variables d’environnement du
            serveur, puis redémarrez.
          </span>
        </div>
      )}

      <div className="grid ai-main">
        <Card
          title="Assistant conversationnel"
          sub="Connecté à vos données Haven · aucune modification sans votre confirmation"
        >
          <AssistantChat
            userId={ctx.userId}
            canEdit={ctx.canEdit}
            configured={configured}
            leads={leads}
            properties={properties}
            preset={preset}
          />
        </Card>
        <Card title="Score des leads" sub="Vos opportunités ouvertes les mieux notées">
          {topLeads.length === 0 ? (
            <Empty>Aucun lead en cours.</Empty>
          ) : (
            topLeads.map((l) => (
              <Link key={l.id} className="list-row link-row" href={`/leads/${l.id}`}>
                <Avatar name={l.name} />
                <span className="grow">
                  <span className="strong">{l.name}</span>
                  <span className="small muted agenda-sub">{l.stage}</span>
                </span>
                <span className="score">
                  <span>{l.score}</span>
                  <span className="scorebar">
                    <i style={{ width: `${l.score}%` }} />
                  </span>
                </span>
              </Link>
            ))
          )}
        </Card>
      </div>

      <div className="grid ai-tools">
        <AssistantTools configured={configured} leads={toolLeads} properties={toolProperties} />
      </div>
    </AppShell>
  );
}
