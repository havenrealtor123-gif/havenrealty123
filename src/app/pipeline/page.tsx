import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, Avatar } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { STAGES } from '../leads/constants';
import { StageMove } from './stage-move';

export const metadata: Metadata = { title: 'Pipeline — Haven' };

type Lead = { id: string; name: string; stage: string; source: string };

// One dot colour per stage (last two: Gagné = green, Perdu = red).
const DOTS = ['#9aa8be', '#5c8ae6', '#8c78d8', '#e6ab55', '#36a8a0', '#39a37c', '#c0626a'];
const CLOSED = ['Gagné', 'Perdu'];

export default async function PipelinePage() {
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');

  const supabase = await createClient();
  const { data } = await supabase.from('leads').select('id, name, stage, source').order('name');
  const leads = (data ?? []) as Lead[];

  const open = leads.filter((l) => !CLOSED.includes(l.stage)).length;
  const won = leads.filter((l) => l.stage === 'Gagné').length;
  const rate = leads.length ? Math.round((won / leads.length) * 100) : 0;

  const cards: [string, string | number][] = [
    ['Opportunités ouvertes', open],
    ['Affaires gagnées', won],
    ['Taux de conversion', `${rate} %`],
  ];

  return (
    <AppShell active="pipeline" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Pipeline commercial"
        desc="Visualisez vos opportunités et faites-les progresser vers la signature."
        actions={
          <Link className="btn primary" href="/leads/new">
            <Ico name="plus" />
            Nouveau lead
          </Link>
        }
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
        Utilisez le sélecteur d’étape sur chaque carte pour faire avancer un prospect.
      </p>

      <div className="kanban">
        {STAGES.map((s, i) => {
          const ls = leads.filter((l) => l.stage === s);
          return (
            <section className="kan-col" key={s}>
              <div className="kan-head">
                <div className="inline">
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: DOTS[i % DOTS.length] }} />
                  <strong>{s}</strong>
                  <span className="tiny muted">{ls.length}</span>
                </div>
                <Link className="icon-btn" href="/leads/new" title={`Ajouter dans ${s}`} aria-label={`Ajouter dans ${s}`}>
                  <Ico name="plus" />
                </Link>
              </div>
              {ls.length ? (
                ls.map((l) => (
                  <article className="card kan-card" key={l.id}>
                    <Link className="inline" href={`/leads/${l.id}`}>
                      <Avatar name={l.name} />
                      <span className="grow strong">{l.name}</span>
                      <Ico name="chevron" sm />
                    </Link>
                    <div className="small muted">{l.source || 'Source inconnue'}</div>
                    <StageMove id={l.id} stage={l.stage} name={l.name} />
                  </article>
                ))
              ) : (
                <p className="small muted" style={{ padding: '12px 0', textAlign: 'center' }}>
                  Aucun lead
                </p>
              )}
            </section>
          );
        })}
      </div>
    </AppShell>
  );
}
