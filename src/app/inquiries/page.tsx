import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { PageHead, Card, Empty } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { dateFmt } from '../../lib/ui/format';
import { deleteInquiry, setInquiryStatus } from './actions';
import { KINDS, INQUIRY_STATUSES, requestSummary } from './constants';
import { InquiryForm, type LeadOption, type PropertyOption } from './inquiry-form';

export const metadata: Metadata = { title: 'Demandes — Haven' };

type Row = {
  id: string;
  created_at: string;
  kind: string;
  status: string;
  message: string;
  lead_id: string;
  property_id: string | null;
  details: unknown;
};

const statusColor: Record<string, string> = { Nouvelle: '#c0262d', 'En cours': '#b7791f', Traitée: '#1a7f37' };

export default async function InquiriesPage({ searchParams }: PageProps<'/inquiries'>) {
  const sp = await searchParams;
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  const supabase = await createClient();

  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v ?? '').trim();
  const q = one(sp.q);
  const kind = one(sp.kind);
  const status = one(sp.status);
  const safeQ = q.replace(/[,()%*\\]/g, '').trim();
  const validKind = KINDS.includes(kind);
  const validStatus = INQUIRY_STATUSES.includes(status);
  const filtered = safeQ !== '' || validKind || validStatus;

  let inqQuery = supabase
    .from('inquiries')
    .select('id, created_at, kind, status, message, lead_id, property_id, details')
    .order('created_at', { ascending: false });
  if (safeQ) inqQuery = inqQuery.ilike('message', `%${safeQ}%`);
  if (validKind) inqQuery = inqQuery.eq('kind', kind);
  if (validStatus) inqQuery = inqQuery.eq('status', status);
  const { data: inqData } = await inqQuery;
  const inquiries = (inqData ?? []) as Row[];

  const { data: leadData } = await supabase.from('leads').select('id, name').order('name');
  const leads = (leadData ?? []) as LeadOption[];
  const leadName = new Map(leads.map((l) => [l.id, l.name]));

  const { data: propData } = await supabase.from('properties').select('id, address, city').order('city');
  const propRows = (propData ?? []) as { id: string; address: string; city: string }[];
  const properties: PropertyOption[] = propRows.map((p) => ({ id: p.id, label: `${p.address}, ${p.city}` }));
  const propLabel = new Map(properties.map((p) => [p.id, p.label]));

  const wanted = Array.isArray(sp.lead) ? sp.lead[0] : sp.lead;
  const defaultLeadId = wanted && leadName.has(wanted) ? wanted : '';
  const wantedProp = Array.isArray(sp.property) ? sp.property[0] : sp.property;
  const defaultPropertyId = wantedProp && propLabel.has(wantedProp) ? wantedProp : '';

  return (
    <AppShell active="inquiries" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Demandes"
        desc="Suivez et traitez les demandes entrantes de vos prospects."
        actions={
          <Link className="btn primary" href="#add">
            <Ico name="plus" />
            Ajouter une demande
          </Link>
        }
      />

      <section className="card">
        <form method="get" className="toolbar">
          <div className="search-box">
            <Ico name="search" sm />
            <input name="q" defaultValue={q} placeholder="Message…" aria-label="Rechercher dans les messages" />
          </div>
          <select name="kind" defaultValue={validKind ? kind : ''} aria-label="Type">
            <option value="">Tous les types</option>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          <select name="status" defaultValue={validStatus ? status : ''} aria-label="Statut">
            <option value="">Tous les statuts</option>
            {INQUIRY_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button type="submit" className="btn">
            Filtrer
          </button>
          {filtered ? (
            <Link className="btn ghost" href="/inquiries">
              <Ico name="x" />
              Effacer
            </Link>
          ) : null}
        </form>

        {inquiries.length === 0 ? (
          <Empty>{filtered ? 'Aucune demande ne correspond au filtre.' : 'Aucune demande pour l’instant.'}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {['Date', 'Type', 'Statut', 'Lead', 'Propriété', 'Message', 'Actions'].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {inquiries.map((i) => (
                  <tr key={i.id}>
                    <td>{dateFmt(i.created_at)}</td>
                    <td>
                      {i.kind}
                      {requestSummary(i.details) ? <div className="tiny muted">{requestSummary(i.details)}</div> : null}
                    </td>
                    <td>
                      <form action={setInquiryStatus} className="inline">
                        <span
                          aria-hidden="true"
                          style={{ width: 8, height: 8, borderRadius: '50%', background: statusColor[i.status] ?? '#999', flex: '0 0 auto' }}
                        />
                        <input type="hidden" name="id" value={i.id} />
                        <select name="status" defaultValue={i.status} aria-label="Statut">
                          {INQUIRY_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                        <button type="submit" className="btn ghost">
                          OK
                        </button>
                      </form>
                    </td>
                    <td>{i.lead_id ? leadName.get(i.lead_id) ?? '—' : '—'}</td>
                    <td>{i.property_id ? propLabel.get(i.property_id) ?? '—' : '—'}</td>
                    <td style={{ maxWidth: 280, whiteSpace: 'pre-wrap' }}>
                      {i.message.length > 140 ? `${i.message.slice(0, 140)}…` : i.message}
                    </td>
                    <td>
                      <div className="inline">
                        <Link className="btn ghost" href={`/inquiries/${i.id}/edit`}>
                          <Ico name="edit" sm />
                          Modifier
                        </Link>
                        <form action={deleteInquiry}>
                          <input type="hidden" name="id" value={i.id} />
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
            {inquiries.length} demande(s){filtered ? ' · filtré' : ''}
          </span>
        </div>
      </section>

      <div id="add" style={{ marginTop: 18 }}>
        <Card title="Ajouter une demande">
          <InquiryForm leads={leads} properties={properties} defaultLeadId={defaultLeadId} defaultPropertyId={defaultPropertyId} />
        </Card>
      </div>
    </AppShell>
  );
}
