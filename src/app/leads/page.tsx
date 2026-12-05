import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { Nav } from '../../components/nav';
import { deleteLead } from './actions';
import { LeadForm } from './lead-form';
import { STAGES } from './constants';
import { getAssignees } from '../../lib/assignees';

export const metadata: Metadata = { title: 'Leads — Haven' };

type Row = {
  id: string;
  name: string;
  email: string;
  phone: string;
  stage: string;
  source: string;
  assigned_to: string | null;
};

const PAGE_SIZE = 20;

export default async function LeadsPage({ searchParams }: PageProps<'/leads'>) {
  const { q: qParam, stage: stageParam, assignee: assigneeParam, page: pageParam } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect('/auth/login');
  }

  const q = (Array.isArray(qParam) ? qParam[0] : qParam ?? '').trim();
  const stage = Array.isArray(stageParam) ? stageParam[0] : stageParam ?? '';
  const assignee = Array.isArray(assigneeParam) ? assigneeParam[0] : assigneeParam ?? '';
  // Strip characters that would break the PostgREST or() filter syntax; RLS
  // still constrains everything to the user's tenant regardless.
  const safeQ = q.replace(/[,()%*\\]/g, '').trim();

  // Assignment options and the (validated) assignee filter: "me", "none", or a
  // member's user_id.
  const assignees = await getAssignees();
  const assigneeEmail = new Map(assignees.map((a) => [a.user_id, a.email]));
  const assigneeIds = new Set(assignees.map((a) => a.user_id));
  const validAssignee = assignee === 'me' || assignee === 'none' || assigneeIds.has(assignee);

  const filtered = safeQ !== '' || (stage !== '' && STAGES.includes(stage)) || (assignee !== '' && validAssignee);

  // Carry the active filters into the CSV export so it matches the view.
  const exportParams = new URLSearchParams();
  if (q) exportParams.set('q', q);
  if (stage && STAGES.includes(stage)) exportParams.set('stage', stage);
  if (assignee !== '' && validAssignee) exportParams.set('assignee', assignee);
  const exportQs = exportParams.toString();
  const exportHref = exportQs ? `/leads/export?${exportQs}` : '/leads/export';

  const page = Math.max(1, Number.parseInt(Array.isArray(pageParam) ? pageParam[0] : pageParam ?? '', 10) || 1);
  const from = (page - 1) * PAGE_SIZE;

  // RLS restricts this to the current user's tenant automatically. `count:
  // 'exact'` returns the total matching rows so we can paginate with range().
  let query = supabase
    .from('leads')
    .select('id, name, email, phone, stage, source, assigned_to', { count: 'exact' })
    .order('name');
  if (safeQ) query = query.or(`name.ilike.%${safeQ}%,email.ilike.%${safeQ}%`);
  if (stage && STAGES.includes(stage)) query = query.eq('stage', stage);
  if (assignee === 'me') query = query.eq('assigned_to', user.id);
  else if (assignee === 'none') query = query.is('assigned_to', null);
  else if (assigneeIds.has(assignee)) query = query.eq('assigned_to', assignee);
  const { data, count } = await query.range(from, from + PAGE_SIZE - 1);
  const leads = (data ?? []) as Row[];

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (p: number) => {
    const sp = new URLSearchParams(exportParams);
    if (p > 1) sp.set('page', String(p));
    const qs = sp.toString();
    return qs ? `/leads?${qs}` : '/leads';
  };

  const cell: React.CSSProperties = { padding: '6px 10px', borderBottom: '1px solid #eee', textAlign: 'left' };
  const btn: React.CSSProperties = { padding: '4px 8px', cursor: 'pointer', color: '#c0262d' };
  const control: React.CSSProperties = { padding: 8 };

  return (
    <main style={{ maxWidth: 720, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <h1 style={{ marginTop: 0 }}>Leads</h1>

      <form method="get" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
        <input name="q" defaultValue={q} placeholder="Nom ou email…" style={control} />
        <select name="stage" defaultValue={stage} style={control}>
          <option value="">Toutes les étapes</option>
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select name="assignee" defaultValue={validAssignee ? assignee : ''} style={control}>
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
        <button type="submit" style={{ padding: '8px 12px' }}>
          Filtrer
        </button>
        {filtered ? <Link href="/leads">Réinitialiser</Link> : null}
        {leads.length > 0 ? (
          <a href={exportHref} style={{ marginLeft: 'auto' }}>
            Exporter CSV
          </a>
        ) : null}
      </form>

      {leads.length === 0 ? (
        <p>{filtered ? 'Aucun lead ne correspond au filtre.' : 'Aucun lead pour l’instant. Ajoute le premier ci-dessous.'}</p>
      ) : (
        <table style={{ borderCollapse: 'collapse', width: '100%', marginBottom: 24 }}>
          <thead>
            <tr>
              <th style={cell}>Nom</th>
              <th style={cell}>Email</th>
              <th style={cell}>Téléphone</th>
              <th style={cell}>Étape</th>
              <th style={cell}>Source</th>
              <th style={cell}>Assigné</th>
              <th style={cell}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((l) => (
              <tr key={l.id}>
                <td style={cell}>
                  <Link href={`/leads/${l.id}`}>{l.name}</Link>
                </td>
                <td style={cell}>{l.email}</td>
                <td style={cell}>{l.phone || '—'}</td>
                <td style={cell}>{l.stage}</td>
                <td style={cell}>{l.source || '—'}</td>
                <td style={cell}>{l.assigned_to ? assigneeEmail.get(l.assigned_to) ?? '—' : '—'}</td>
                <td style={cell}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Link href={`/leads/${l.id}/edit`} style={{ padding: '4px 8px' }}>
                      Modifier
                    </Link>
                    <form action={deleteLead}>
                      <input type="hidden" name="id" value={l.id} />
                      <button type="submit" style={btn}>
                        Supprimer
                      </button>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {totalPages > 1 ? (
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', margin: '0 0 24px' }}>
          {page > 1 ? <Link href={pageHref(page - 1)}>← Précédent</Link> : <span style={{ color: '#bbb' }}>← Précédent</span>}
          <span style={{ color: '#555' }}>
            Page {page} sur {totalPages} · {total} au total
          </span>
          {page < totalPages ? (
            <Link href={pageHref(page + 1)}>Suivant →</Link>
          ) : (
            <span style={{ color: '#bbb' }}>Suivant →</span>
          )}
        </div>
      ) : null}

      <h2 style={{ fontSize: 18 }}>Ajouter un lead</h2>
      <LeadForm assignees={assignees} />
    </main>
  );
}
