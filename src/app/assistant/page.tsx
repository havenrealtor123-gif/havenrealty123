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

/** Heuristic lead score (0–100) derived from the pipeline stage — real leads
 *  carry no numeric score, so the ranking reflects how advanced each deal is. */
const STAGE_SCORE: Record<string, number> = {
  Gagné: 100,
  Négociation: 85,
  Visite: 70,
  Qualifié: 55,
  Contacté: 40,
  Nouveau: 20,
  Perdu: 10,
};
const scoreOf = (stage: string) => STAGE_SCORE[stage] ?? 30;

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
    ctx.supabase.from('leads').select('id, name, email, stage').order('name').limit(100),
    ctx.supabase.from('properties').select('id, address, city').order('city').limit(100),
  ]);

  const leadRows = (leadsRes.data ?? []) as { id: string; name: string; email: string; stage: string }[];
  const propRows = (propsRes.data ?? []) as { id: string; address: string; city: string }[];

  const leads: PickerItem[] = leadRows.map((l) => ({ type: 'lead', id: l.id, label: l.name, hint: l.email }));
  const properties: PickerItem[] = propRows.map((p) => ({ type: 'property', id: p.id, label: p.address, hint: p.city }));

  // Data for the feature cards.
  const toolLeads: ToolLead[] = leadRows.map((l) => ({ id: l.id, name: l.name, stage: l.stage }));
  const toolProperties: ToolProperty[] = propRows.map((p) => ({ id: p.id, address: p.address }));
  const topLeads = leadRows
    .map((l) => ({ ...l, score: scoreOf(l.stage) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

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
        actions={<span className="badge purple">IA en direct</span>}
      />

      <section className="card ai-hero">
        <div>
          <div className="small" style={{ opacity: 0.8, marginBottom: 8 }}>
            HAVEN INTELLIGENCE
          </div>
          <h1>Moins d’administratif. Plus de relations.</h1>
          <p>Posez vos questions, résumez un prospect, préparez une relance — à partir de vos vraies données.</p>
        </div>
        <Ico name="spark" />
      </section>

      {configured ? null : (
        <div className="notice" style={{ margin: '16px 0', color: '#c0262d' }}>
          <Ico name="shield" sm /> L’assistant n’est pas configuré : ajoutez <code>ANTHROPIC_API_KEY</code> aux variables
          d’environnement du serveur, puis redémarrez.
        </div>
      )}

      <div className="grid equal">
        <Card title="Lead Score" sub="Classement basé sur l’étape du pipeline">
          {topLeads.length === 0 ? (
            <Empty>Aucun lead.</Empty>
          ) : (
            topLeads.map((l) => {
              const color = l.score >= 80 ? '#23a477' : l.score >= 55 ? '#d89a40' : '#94a3b8';
              return (
                <Link key={l.id} className="list-row" href={`/leads/${l.id}`}>
                  <Avatar name={l.name} />
                  <div className="grow strong">{l.name}</div>
                  <div className="score">
                    <span>{l.score}</span>
                    <span className="scorebar">
                      <i style={{ width: `${l.score}%`, background: color }} />
                    </span>
                  </div>
                </Link>
              );
            })
          )}
        </Card>

        <AssistantTools configured={configured} leads={toolLeads} properties={toolProperties} />
      </div>

      <section style={{ marginTop: 18 }}>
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
      </section>
    </AppShell>
  );
}
