import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, StatusBadge, Avatar, Empty } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { deleteLead } from './actions';
import { STAGES, TEMPERATURES } from './constants';
import { getAssignees } from '../../lib/assignees';

export const metadata: Metadata = { title: 'Leads — Haven' };

type Row = {
  id: string;
  name: string;
  email: string;
  phone: string;
  stage: string;
  temperature: string;
  source: string;
  assigned_to: string | null;
};

const PAGE_SIZE = 20;

// Three quick-filter cards at the top (replacing the prototype's lead-temperature
// cards, which have no real equivalent) — meaningful pipeline buckets.
const BUCKETS: { label: string; stage: string; sub: string }[] = [
  { label: 'Nouveaux', stage: 'Nouveau', sub: 'Prospects à qualifier' },
  { label: 'En négociation', stage: 'Négociation', sub: 'Opportunités chaudes' },
  { label: 'Gagnés', stage: 'Gagné', sub: 'Affaires conclues' },
];

export default async function LeadsPage({ searchParams }: PageProps<'/leads'>) {
  const sp = await searchParams;
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  const user = shell.user;

  const supabase = await createClient();
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v ?? '').trim();
  const q = one(sp.q);
  const stage = one(sp.stage);
  const temp = one(sp.temp);
  const assignee = one(sp.assignee);
  const safeQ = q.replace(/[,()%*\\]/g, '').trim();

  const assignees = await getAssignees();
  const assigneeEmail = new Map(assignees.map((a) => [a.user_id, a.email]));
  const assigneeIds = new Set(assignees.map((a) => a.user_id));
  const validAssignee = assignee === 'me' || assignee === 'none' || assigneeIds.has(assignee);
  const validStage = STAGES.includes(stage);
  const validTemp = TEMPERATURES.includes(temp);
  const filtered = safeQ !== '' || validStage || validTemp || (assignee !== '' && validAssignee);

  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1);
  const from = (page - 1) * PAGE_SIZE;

  // RLS scopes everything to the current tenant.
  let query = supabase
    .from('leads')
    .select('id, name, email, phone, stage, temperature, source, assigned_to', { count: 'exact' })
    .order('name');
  if (safeQ) query = query.or(`name.ilike.%${safeQ}%,email.ilike.%${safeQ}%`);
  if (validStage) query = query.eq('stage', stage);
  if (validTemp) query = query.eq('temperature', temp);
  if (assignee === 'me') query = query.eq('assigned_to', user.id);
  else if (assignee === 'none') query = query.is('assigned_to', null);
  else if (assigneeIds.has(assignee)) query = query.eq('assigned_to', assignee);
  const { data, count } = await query.range(from, from + PAGE_SIZE - 1);
  const leads = (data ?? []) as Row[];

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Stage tallies for the three quick-filter cards (all leads, RLS-scoped).
  const { data: stageRows } = await supabase.from('leads').select('stage');
  const tally = (s: string) => (stageRows ?? []).filter((r) => (r as { stage: string }).stage === s).length;

  // Preserve filters across links.
  const baseParams = new URLSearchParams();
  if (q) baseParams.set('q', q);
  if (validStage) baseParams.set('stage', stage);
  if (validTemp) baseParams.set('temp', temp);
  if (assignee !== '' && validAssignee) baseParams.set('assignee', assignee);
  const pageHref = (p: number) => {
    const u = new URLSearchParams(baseParams);
    if (p > 1) u.set('page', String(p));
    const s = u.toString();
    return s ? `/leads?${s}` : '/leads';
  };
  const exportHref = baseParams.toString() ? `/leads/export?${baseParams}` : '/leads/export';

  return (
    <AppShell active="leads" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Leads"
        desc="Centralisez vos prospects et identifiez les meilleures opportunités."
        actions={
          <>
            <a className="btn" href={exportHref}>
              <Ico name="download" />
              Exporter CSV
            </a>
            <Link className="btn primary" href="/leads/new">
              <Ico name="plus" />
              Nouveau lead
            </Link>
          </>
        }
      />

      <div className="grid three" style={{ marginBottom: 18 }}>
        {BUCKETS.map((b) => (
          <Link className="card pad" href={`/leads?stage=${encodeURIComponent(b.stage)}`} key={b.stage} style={{ color: 'var(--text)' }}>
            <div className="inline" style={{ justifyContent: 'space-between' }}>
              <StatusBadge value={b.stage} />
              <Ico name="arrow" sm />
            </div>
            <div style={{ fontSize: 25, fontWeight: 720, marginTop: 9 }}>{tally(b.stage)}</div>
            <div className="small muted">{b.sub}</div>
          </Link>
        ))}
      </div>

      <section className="card">
        <form method="get" className="toolbar">
          <div className="search-box">
            <Ico name="search" sm />
            <input name="q" defaultValue={q} placeholder="Nom, email…" aria-label="Rechercher un prospect" />
          </div>
          <select name="stage" defaultValue={validStage ? stage : ''} aria-label="Étape">
            <option value="">Toutes les étapes</option>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select name="temp" defaultValue={validTemp ? temp : ''} aria-label="Température">
            <option value="">Toutes les températures</option>
            {TEMPERATURES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select name="assignee" defaultValue={validAssignee ? assignee : ''} aria-label="Agent assigné">
            <option value="">Tous les agents</option>
            <option value="me">Assigné à moi</option>
            <option value="none">Non assigné</option>
            {assignees
              .filter((a) => a.user_id !== user.id)
              .map((a) => (
                <option key={a.user_id} value={a.user_id}>
                  {a.email}
                </option>
              ))}
          </select>
          <button type="submit" className="btn">
            Filtrer
          </button>
          {filtered ? (
            <Link className="btn ghost" href="/leads">
              <Ico name="x" />
              Effacer
            </Link>
          ) : null}
        </form>

        {leads.length === 0 ? (
          <Empty>{filtered ? 'Aucun prospect trouvé.' : 'Aucun lead pour l’instant. Ajoutez le premier.'}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {['Nom', 'Téléphone', 'Email', 'Source', 'Température', 'Étape', 'Assigné', 'Actions'].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {leads.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <Link className="inline" href={`/leads/${l.id}`}>
                        <Avatar name={l.name} />
                        <span className="strong">{l.name}</span>
                      </Link>
                    </td>
                    <td>{l.phone || '—'}</td>
                    <td>{l.email}</td>
                    <td>{l.source || '—'}</td>
                    <td>
                      <StatusBadge value={l.temperature} />
                    </td>
                    <td>
                      <StatusBadge value={l.stage} />
                    </td>
                    <td>{l.assigned_to ? assigneeEmail.get(l.assigned_to) ?? '—' : '—'}</td>
                    <td>
                      <div className="inline">
                        <Link className="btn ghost" href={`/leads/${l.id}/edit`}>
                          <Ico name="edit" sm />
                          Modifier
                        </Link>
                        <form action={deleteLead}>
                          <input type="hidden" name="id" value={l.id} />
                          <button type="submit" className="btn ghost danger" title="Supprimer" aria-label="Supprimer">
                            <Ico name="trash" sm />
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="table-foot">
          <span className="small muted">
            {total} prospect(s){filtered ? ' · filtré' : ''}
          </span>
          {totalPages > 1 ? (
            <div className="inline">
              {page > 1 ? (
                <a className="btn ghost" href={pageHref(page - 1)}>
                  <Ico name="left" sm />
                </a>
              ) : null}
              <span className="small muted">
                Page {page} / {totalPages}
              </span>
              {page < totalPages ? (
                <a className="btn ghost" href={pageHref(page + 1)}>
                  <Ico name="chevron" sm />
                </a>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
    </AppShell>
  );
}
