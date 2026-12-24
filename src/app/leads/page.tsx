import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, StatusBadge, Avatar, Empty, ErrorState, Pager, StatCard } from '../../lib/ui/primitives';
import { RefreshButton } from '../../components/refresh-button';
import { Ico } from '../../lib/ui/icons';
import { money } from '../../lib/ui/format';
import { getAgentLocale } from '../../lib/ui/locale';
import { STAGES, TEMPERATURES } from './constants';
import { getAssignees } from '../../lib/assignees';
import { LeadsToolbar } from './leads-toolbar';
import { NewLeadModal } from './new-lead-modal';

export const metadata: Metadata = { title: 'Leads — Haven' };

type Row = {
  id: string;
  name: string;
  email: string;
  phone: string;
  stage: string;
  temperature: string;
  source: string;
  budget: number;
  score: number;
  assigned_to: string | null;
};

const PAGE_SIZE = 20;

// Three quick-filter cards at the top, matching the prototype: one per lead
// temperature (Chaud / Tiède / Froid), linking to that temperature's filter.
const LOOK: Record<string, [icon: string, tone: string]> = { Chaud: ['flame', 'red'], Tiède: ['sun', 'gold'], Froid: ['snow', 'cold'] };
const BUCKETS = TEMPERATURES.map((t) => ({ temp: t, sub: `Prospects ${t.toLowerCase()}s`, icon: LOOK[t][0], tone: LOOK[t][1] }));

export default async function LeadsPage({ searchParams }: PageProps<'/leads'>) {
  const sp = await searchParams;
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  const user = shell.user;

  const supabase = await createClient();
  const { currency } = await getAgentLocale();
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v ?? '').trim();
  const q = one(sp.q);
  const stage = one(sp.stage);
  const temp = one(sp.temp);
  const assignee = one(sp.assignee);
  const safeQ = q.replace(/[,()%*\\]/g, '').trim();

  const assignees = await getAssignees();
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
    .select('id, name, email, phone, stage, temperature, source, budget, score, assigned_to', { count: 'exact' })
    .order('name');
  if (safeQ) query = query.or(`name.ilike.%${safeQ}%,email.ilike.%${safeQ}%,phone.ilike.%${safeQ}%`);
  if (validStage) query = query.eq('stage', stage);
  if (validTemp) query = query.eq('temperature', temp);
  if (assignee === 'me') query = query.eq('assigned_to', user.id);
  else if (assignee === 'none') query = query.is('assigned_to', null);
  else if (assigneeIds.has(assignee)) query = query.eq('assigned_to', assignee);
  const { data, count, error: failure } = await query.range(from, from + PAGE_SIZE - 1);
  const leads = (data ?? []) as Row[];

  // Latest website request of each lead shown: its type and the listing concerned.
  const latest = new Map<string, string>();
  if (leads.length) {
    const { data: asked } = await supabase.from('inquiries').select('lead_id, kind, property_id, created_at').in('lead_id', leads.map((l) => l.id)).order('created_at', { ascending: false });
    const rows = (asked ?? []) as { lead_id: string; kind: string; property_id: string | null }[];
    const ids = [...new Set(rows.map((r) => r.property_id).filter((id): id is string => Boolean(id)))];
    const { data: homes } = ids.length ? await supabase.from('properties').select('id, address').in('id', ids) : { data: [] };
    const address = new Map(((homes ?? []) as { id: string; address: string }[]).map((h) => [h.id, h.address]));
    for (const r of rows) if (!latest.has(r.lead_id)) latest.set(r.lead_id, [r.kind, r.property_id ? address.get(r.property_id) : ''].filter(Boolean).join(' · '));
  }

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Temperature tallies for the three quick-filter cards (all leads, RLS-scoped).
  const { data: tempRows } = await supabase.from('leads').select('temperature');
  const tally = (t: string) => (tempRows ?? []).filter((r) => (r as { temperature: string }).temperature === t).length;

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
            <NewLeadModal currency={currency} />
          </>
        }
      />

      <div className="grid stat-cards">
        {BUCKETS.map((b) => (
          <StatCard
            key={b.temp}
            icon={b.icon}
            tone={b.tone}
            value={tally(b.temp)}
            label={b.sub}
            href={`/leads?temp=${encodeURIComponent(b.temp)}`}
            current={temp === b.temp}
          />
        ))}
      </div>

      <section className="card">
        <LeadsToolbar
          q={q}
          temp={validTemp ? temp : ''}
          stage={validStage ? stage : ''}
          assignee={validAssignee ? assignee : ''}
          assignees={assignees}
          currentUserId={user.id}
        />

        {failure ? (
          <ErrorState action={<RefreshButton />}>Vos leads n’ont pas pu être chargés. Réessayez.</ErrorState>
        ) : leads.length === 0 ? (
          <Empty
            action={
              filtered ? (
                <Link className="btn" href="/leads">
                  Effacer les filtres
                </Link>
              ) : null
            }
          >
            {filtered ? 'Aucun prospect trouvé.' : 'Aucun lead pour l’instant. Ajoutez le premier.'}
          </Empty>
        ) : (
          <div className="table-wrap">
            <table className="rows">
              <thead>
                <tr>
                  {['Nom', 'Contact', 'Budget', 'Source', 'Score IA', 'Température', 'Statut', ''].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {leads.map((l) => (
                  <tr key={l.id}>
                    <td className="cell-main">
                      <Link className="inline row-link" href={`/leads/${l.id}`}>
                        <Avatar name={l.name} />
                        <span className="strong">{l.name}</span>
                      </Link>
                    </td>
                    <td data-label="Contact" className="cell-contact">
                      <a href={`mailto:${l.email}`} title={l.email}>{l.email}</a>
                      {l.phone ? <a className="muted" href={`tel:${l.phone.replace(/[^+\d]/g, '')}`}>{l.phone}</a> : <span className="muted">Pas de téléphone</span>}
                    </td>
                    <td data-label="Budget" className="strong">{money(l.budget, currency)}</td>
                    <td data-label="Source">
                      {l.source || '—'}
                      {latest.has(l.id) ? <div className="tiny muted">{latest.get(l.id)}</div> : null}
                    </td>
                    <td data-label="Score IA">
                      <div className="score">
                        <span>{l.score}</span>
                        <span className="scorebar">
                          <i style={{ width: `${Math.max(0, Math.min(100, l.score))}%` }} />
                        </span>
                      </div>
                    </td>
                    <td data-label="Température">
                      <StatusBadge value={l.temperature} />
                    </td>
                    <td data-label="Statut">
                      <StatusBadge value={l.stage} />
                    </td>
                    <td className="cell-go">
                      <Link className="btn" href={`/leads/${l.id}`} aria-label={`Détail de ${l.name}`}>
                        Détail
                        <Ico name="chevron" sm />
                      </Link>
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
          <Pager page={page} totalPages={totalPages} href={pageHref} />
        </div>
      </section>
    </AppShell>
  );
}
