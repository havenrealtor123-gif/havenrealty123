import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, Avatar, StatusBadge } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { getAgentLocale } from '../../lib/ui/locale';
import { money } from '../../lib/ui/format';
import { STAGES } from '../leads/constants';
import { NewLeadModal } from '../leads/new-lead-modal';
import { StageMove } from './stage-move';
import { KanbanBoard } from './kanban-board';

export const metadata: Metadata = { title: 'Pipeline — Haven' };

type Lead = { id: string; name: string; stage: string; source: string; budget: number; score: number; temperature: string };

// One dot colour per stage: Nouveau, Contacté, Qualifié, Visite, Négociation, Sous contrat, Gagné, Perdu.
const DOTS = ['#9aa8be', '#5c8ae6', '#8c78d8', '#e6ab55', '#36a8a0', '#3b9ec7', '#39a37c', '#c0626a'];
const CLOSED = ['Gagné', 'Perdu'];

export default async function PipelinePage() {
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');

  const supabase = await createClient();
  const { data } = await supabase.from('leads').select('id, name, stage, source, budget, score, temperature').order('name');
  const leads = (data ?? []) as Lead[];
  const { currency } = await getAgentLocale();

  const openLeads = leads.filter((l) => !CLOSED.includes(l.stage));
  const totalBudget = leads.reduce((s, l) => s + (l.budget || 0), 0);
  // Weighted value: prototype weights Fermé gagné at 100 %, Sous contrat 90 %,
  // Négociation 60 %, Visite 40 %, Qualifié 25 %, Contacté 10 %, Nouveau 5 %.
  const WEIGHTS: Record<string, number> = {
    Nouveau: 0.05, Contacté: 0.1, Qualifié: 0.25, Visite: 0.4,
    'Négociation': 0.6, 'Sous contrat': 0.9, 'Gagné': 1, Perdu: 0,
  };
  const weighted = leads.reduce((s, l) => s + (l.budget || 0) * (WEIGHTS[l.stage] ?? 0), 0);

  const cards: [string, string][] = [
    ['Opportunités ouvertes', String(openLeads.length)],
    ['Valeur brute du pipeline', money(totalBudget, currency)],
    ['Valeur pondérée', money(weighted, currency)],
  ];

  return (
    <AppShell active="pipeline" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Pipeline commercial"
        desc="Visualisez vos opportunités et faites-les progresser vers la signature."
        actions={<NewLeadModal currency={currency} />}
      />

      <div className="grid three" style={{ marginBottom: 18 }}>
        {cards.map(([t, v]) => (
          <div className="card pad" key={t}>
            <div className="small muted">{t}</div>
            <div style={{ fontSize: 25, fontWeight: 720, marginTop: 8 }}>{v}</div>
          </div>
        ))}
      </div>

      <p className="muted small" style={{ marginBottom: 10 }}>
        Glissez-déposez une carte ou utilisez le sélecteur d’étape sur mobile.
      </p>

      <KanbanBoard className="kanban" style={{ gridTemplateColumns: `repeat(${STAGES.length}, minmax(218px, 1fr))` }}>
        {STAGES.map((s, i) => {
          const ls = leads.filter((l) => l.stage === s);
          const colBudget = ls.reduce((sum, l) => sum + (l.budget || 0), 0);
          return (
            <section className="kan-col" key={s} data-drop-stage={s}>
              <div className="kan-head">
                <div className="inline">
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: DOTS[i % DOTS.length] }} />
                  <strong>{s}</strong>
                  <span className="tiny muted">{ls.length}</span>
                </div>
                <span className="tiny muted">{money(colBudget, currency)}</span>
              </div>
              {ls.length ? (
                ls.map((l) => (
                  <article className="card kan-card" key={l.id} draggable data-drag-lead={l.id}>
                    <Link className="inline" href={`/leads/${l.id}`}>
                      <Avatar name={l.name} />
                      <span className="grow strong">{l.name}</span>
                      <Ico name="chevron" sm />
                    </Link>
                    <div className="strong">{money(l.budget, currency)}</div>
                    <div className="inline" style={{ marginTop: 4, gap: 6 }}>
                      <StatusBadge value={l.temperature} />
                      <span className="small muted">IA {l.score}</span>
                    </div>
                    <StageMove id={l.id} stage={l.stage} name={l.name} />
                  </article>
                ))
              ) : (
                <p className="small muted" style={{ padding: '12px 0', textAlign: 'center' }}>
                  Déposer un lead ici
                </p>
              )}
            </section>
          );
        })}
      </KanbanBoard>
    </AppShell>
  );
}
