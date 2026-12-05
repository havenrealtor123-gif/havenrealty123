import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../../lib/supabase/server';
import { AppShell } from '../../../../components/app-shell';
import { getShellData } from '../../../../lib/ui/shell-data';
import { PageHead, Card } from '../../../../lib/ui/primitives';
import { Ico } from '../../../../lib/ui/icons';
import { InquiryEditForm, type InquiryValues } from './edit-form';
import type { LeadOption, PropertyOption } from '../../inquiry-form';

export const metadata: Metadata = { title: 'Modifier la demande — Haven' };

export default async function EditInquiryPage({ params }: PageProps<'/inquiries/[id]/edit'>) {
  const { id } = await params;
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  const supabase = await createClient();

  const { data } = await supabase.from('inquiries').select('id, lead_id, property_id, kind, message').eq('id', id).maybeSingle();
  if (!data) notFound();
  const inquiry = data as InquiryValues;

  const { data: leadData } = await supabase.from('leads').select('id, name').order('name');
  const leads = (leadData ?? []) as LeadOption[];
  const { data: propData } = await supabase.from('properties').select('id, address, city').order('city');
  const propRows = (propData ?? []) as { id: string; address: string; city: string }[];
  const properties: PropertyOption[] = propRows.map((p) => ({ id: p.id, label: `${p.address}, ${p.city}` }));

  return (
    <AppShell active="inquiries" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Modifier la demande"
        actions={
          <Link className="btn" href="/inquiries">
            <Ico name="left" />
            Retour
          </Link>
        }
      />
      <div className="grid two">
        <div className="stack">
          <Card title="Détails de la demande">
            <InquiryEditForm inquiry={inquiry} leads={leads} properties={properties} />
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
