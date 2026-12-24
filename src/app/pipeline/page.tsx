import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, ErrorState, StatCard } from '../../lib/ui/primitives';
import { getAgentLocale } from '../../lib/ui/locale';
import { money } from '../../lib/ui/format';
import { NewLeadModal } from '../leads/new-lead-modal';
import { RefreshButton } from '../../components/refresh-button';
import { KanbanBoard, type PipelineLead } from './kanban-board';

export const metadata: Metadata = { title: 'Pipeline — Haven' };

const CLOSED = ['Gagné', 'Perdu'];

export default async function PipelinePage() {
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');

  const supabase = await createClient();
  const { data, error: failure } = await supabase.from('leads').select('id, name, stage, budget, score, temperature').order('name');
  const leads = (data ?? []) as PipelineLead[];
  const { currency } = await getAgentLocale();

  const openLeads = leads.filter((l) => !CLOSED.includes(l.stage));
  // Both values cover the deals still open: won and lost ones are no longer in the pipeline.
  const totalBudget = openLeads.reduce((s, l) => s + (l.budget || 0), 0);
  // Weighted value: Sous contrat 90 %,
  // Négociation 60 %, Visite 40 %, Qualifié 25 %, Contacté 10 %, Nouveau 5 %.
  const WEIGHTS: Record<string, number> = {
    Nouveau: 0.05, Contacté: 0.1, Qualifié: 0.25, Visite: 0.4,
    'Négociation': 0.6, 'Sous contrat': 0.9,
  };
  const weighted = openLeads.reduce((s, l) => s + (l.budget || 0) * (WEIGHTS[l.stage] ?? 0), 0);

  const cards: [string, string, string, string][] = [
    ['users', '', 'Opportunités ouvertes', String(openLeads.length)],
    ['coins', 'gold', 'Valeur brute du pipeline', money(totalBudget, currency)],
    ['chart', '', 'Valeur pondérée', money(weighted, currency)],
  ];

  return (
    <AppShell active="pipeline" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Pipeline commercial"
        desc="Visualisez vos opportunités et faites-les progresser vers la signature."
        actions={<NewLeadModal currency={currency} />}
      />

      {failure ? (
        <section className="card">
          <ErrorState action={<RefreshButton />}>Votre pipeline n’a pas pu être chargé. Réessayez.</ErrorState>
        </section>
      ) : (
        <>
          <div className="grid stat-cards wide-values">
            {cards.map(([icon, tone, label, value]) => (
              <StatCard key={label} icon={icon} tone={tone} label={label} value={value} />
            ))}
          </div>
          <p className="muted small kan-help">Glissez une carte vers une autre étape, ou choisissez l’étape dans la carte.</p>
          <KanbanBoard leads={leads} currency={currency} />
        </>
      )}
    </AppShell>
  );
}
