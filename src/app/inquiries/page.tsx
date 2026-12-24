import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { AppShell } from '../../components/app-shell';
import { getShellData } from '../../lib/ui/shell-data';
import { AutoSelect, ConfirmForm } from '../../components/form-controls';
import { RefreshButton } from '../../components/refresh-button';
import { PageHead, Empty, ErrorState, StatCard } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { dateFmt } from '../../lib/ui/format';
import { deleteInquiry, setInquiryStatus } from './actions';
import { KINDS, INQUIRY_STATUSES, requestSummary } from './constants';
import { InquiriesToolbar } from './inquiries-toolbar';
import { NewInquiry } from './new-inquiry';
import type { LeadOption, PropertyOption } from './inquiry-form';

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

const LOOK: Record<string, { icon: string; tone: string; label: string }> = {
  Nouvelle: { icon: 'inbox', tone: 'red', label: 'Nouvelles' },
  'En cours': { icon: 'clock', tone: 'gold', label: 'En cours' },
  Traitée: { icon: 'check', tone: '', label: 'Traitées' },
};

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
  const { data: inqData, error: failure } = await inqQuery;
  const inquiries = (inqData ?? []) as Row[];

  // Tallies across all inquiries, whatever the filters.
  const { data: allData } = await supabase.from('inquiries').select('status');
  const tally = (s: string) => ((allData ?? []) as { status: string }[]).filter((i) => i.status === s).length;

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
          <NewInquiry
            key={`${defaultLeadId}|${defaultPropertyId}`}
            leads={leads}
            properties={properties}
            defaultLeadId={defaultLeadId}
            defaultPropertyId={defaultPropertyId}
          />
        }
      />

      <div className="grid stat-cards">
        {INQUIRY_STATUSES.map((s) => (
          <StatCard
            key={s}
            {...LOOK[s]}
            value={tally(s)}
            href={`/inquiries?status=${encodeURIComponent(s)}`}
            current={status === s}
          />
        ))}
      </div>

      <section className="card">
        <InquiriesToolbar q={q} kind={validKind ? kind : ''} status={validStatus ? status : ''} filtered={filtered} />

        {failure ? (
          <ErrorState action={<RefreshButton />}>Vos demandes n’ont pas pu être chargées. Réessayez.</ErrorState>
        ) : inquiries.length === 0 ? (
          <Empty
            action={
              filtered ? (
                <Link className="btn" href="/inquiries">
                  Effacer les filtres
                </Link>
              ) : null
            }
          >
            {filtered ? 'Aucune demande ne correspond à ces filtres.' : 'Aucune demande pour l’instant.'}
          </Empty>
        ) : (
          <div className="table-wrap">
            <table className="rows inquiry-rows">
              <thead>
                <tr>
                  {['Lead', 'Demande', 'Message', 'Propriété', 'Statut', 'Actions'].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {inquiries.map((i) => (
                  <tr key={i.id}>
                    <td className="cell-main">
                      <Link className="strong row-link" href={`/leads/${i.lead_id}`}>
                        {leadName.get(i.lead_id) ?? 'Lead'}
                      </Link>
                      <div className="small muted">{dateFmt(i.created_at)}</div>
                    </td>
                    <td data-label="Demande">
                      {i.kind}
                      {requestSummary(i.details) ? <div className="tiny muted">{requestSummary(i.details)}</div> : null}
                    </td>
                    <td data-label="Message" className="cell-message">
                      {i.message.length > 140 ? `${i.message.slice(0, 140)}…` : i.message}
                    </td>
                    <td data-label="Propriété" className="cell-home">
                      {i.property_id && propLabel.has(i.property_id) ? (
                        <Link className="text-link" href={`/properties/${i.property_id}`}>
                          {propLabel.get(i.property_id)}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td data-label="Traitement" className={`cell-status ${LOOK[i.status]?.tone ?? ''}`}>
                      <AutoSelect
                        action={setInquiryStatus}
                        fields={{ id: i.id }}
                        name="status"
                        value={i.status}
                        options={INQUIRY_STATUSES}
                        label={`Statut de la demande de ${leadName.get(i.lead_id) ?? 'ce lead'}`}
                      />
                    </td>
                    <td className="cell-go">
                      <div className="inline">
                        <Link className="btn" href={`/inquiries/${i.id}/edit`}>
                          <Ico name="edit" sm />
                          Modifier
                        </Link>
                        <ConfirmForm
                          action={deleteInquiry}
                          fields={{ id: i.id }}
                          title="Supprimer cette demande ?"
                          text="La demande sera supprimée définitivement. La fiche du lead est conservée."
                          confirmLabel="Supprimer la demande"
                          className="icon-btn danger"
                          ariaLabel={`Supprimer la demande de ${leadName.get(i.lead_id) ?? 'ce lead'}`}
                        />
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
    </AppShell>
  );
}
