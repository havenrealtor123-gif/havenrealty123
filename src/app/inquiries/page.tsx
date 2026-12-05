import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { Nav } from '../../components/nav';
import { deleteInquiry } from './actions';
import { KINDS } from './constants';
import { InquiryForm, type LeadOption, type PropertyOption } from './inquiry-form';

export const metadata: Metadata = { title: 'Demandes — Haven' };

type Row = {
  id: string;
  created_at: string;
  kind: string;
  message: string;
  lead_id: string;
  property_id: string | null;
};

export default async function InquiriesPage({ searchParams }: PageProps<'/inquiries'>) {
  const { lead: leadParam, property: propertyParam, q: qParam, kind: kindParam } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect('/auth/login');
  }

  const q = (Array.isArray(qParam) ? qParam[0] : qParam ?? '').trim();
  const kind = Array.isArray(kindParam) ? kindParam[0] : kindParam ?? '';
  const safeQ = q.replace(/[,()%*\\]/g, '').trim();
  const filtered = safeQ !== '' || (kind !== '' && KINDS.includes(kind));

  // RLS restricts all queries to the current user's tenant.
  let inqQuery = supabase
    .from('inquiries')
    .select('id, created_at, kind, message, lead_id, property_id')
    .order('created_at', { ascending: false });
  if (safeQ) inqQuery = inqQuery.ilike('message', `%${safeQ}%`);
  if (kind && KINDS.includes(kind)) inqQuery = inqQuery.eq('kind', kind);
  const { data: inqData } = await inqQuery;
  const inquiries = (inqData ?? []) as Row[];

  const { data: leadData } = await supabase.from('leads').select('id, name').order('name');
  const leads = (leadData ?? []) as LeadOption[];
  const leadName = new Map(leads.map((l) => [l.id, l.name]));

  const { data: propData } = await supabase.from('properties').select('id, address, city').order('city');
  const propRows = (propData ?? []) as { id: string; address: string; city: string }[];
  const properties: PropertyOption[] = propRows.map((p) => ({ id: p.id, label: `${p.address}, ${p.city}` }));
  const propLabel = new Map(properties.map((p) => [p.id, p.label]));

  const wanted = Array.isArray(leadParam) ? leadParam[0] : leadParam;
  const defaultLeadId = wanted && leadName.has(wanted) ? wanted : '';

  const wantedProp = Array.isArray(propertyParam) ? propertyParam[0] : propertyParam;
  const defaultPropertyId = wantedProp && propLabel.has(wantedProp) ? wantedProp : '';

  const cell: React.CSSProperties = { padding: '6px 10px', borderBottom: '1px solid #eee', textAlign: 'left', verticalAlign: 'top' };
  const btn: React.CSSProperties = { padding: '4px 8px', cursor: 'pointer', color: '#c0262d' };
  const control: React.CSSProperties = { padding: 8 };

  return (
    <main style={{ maxWidth: 860, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <h1 style={{ marginTop: 0 }}>Demandes</h1>

      <form method="get" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
        <input name="q" defaultValue={q} placeholder="Message…" style={control} />
        <select name="kind" defaultValue={kind} style={control}>
          <option value="">Tous les types</option>
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        <button type="submit" style={{ padding: '8px 12px' }}>
          Filtrer
        </button>
        {filtered ? <Link href="/inquiries">Réinitialiser</Link> : null}
      </form>

      {inquiries.length === 0 ? (
        <p>{filtered ? 'Aucune demande ne correspond au filtre.' : 'Aucune demande pour l’instant.'}</p>
      ) : (
        <table style={{ borderCollapse: 'collapse', width: '100%', marginBottom: 24 }}>
          <thead>
            <tr>
              <th style={cell}>Date</th>
              <th style={cell}>Type</th>
              <th style={cell}>Lead</th>
              <th style={cell}>Propriété</th>
              <th style={cell}>Message</th>
              <th style={cell}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {inquiries.map((i) => (
              <tr key={i.id}>
                <td style={cell}>{new Date(i.created_at).toLocaleDateString('fr-FR')}</td>
                <td style={cell}>{i.kind}</td>
                <td style={cell}>{leadName.get(i.lead_id) ?? '—'}</td>
                <td style={cell}>{i.property_id ? propLabel.get(i.property_id) ?? '—' : '—'}</td>
                <td style={{ ...cell, maxWidth: 280, whiteSpace: 'pre-wrap' }}>
                  {i.message.length > 140 ? `${i.message.slice(0, 140)}…` : i.message}
                </td>
                <td style={cell}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Link href={`/inquiries/${i.id}/edit`} style={{ padding: '4px 8px' }}>
                      Modifier
                    </Link>
                    <form action={deleteInquiry}>
                      <input type="hidden" name="id" value={i.id} />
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

      <h2 style={{ fontSize: 18 }}>Ajouter une demande</h2>
      <InquiryForm
        leads={leads}
        properties={properties}
        defaultLeadId={defaultLeadId}
        defaultPropertyId={defaultPropertyId}
      />
    </main>
  );
}
