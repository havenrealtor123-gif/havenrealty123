import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Nav } from '../../components/nav';
import { getAgentContext } from '../../lib/ai/context';
import { AssistantChat, type PickerItem } from './chat';

export const metadata: Metadata = { title: 'Assistant IA — Haven' };

/**
 * Assistant page. The auth check runs here, next to the data (same pattern as
 * the other CRM screens), and the lead/property pickers are loaded server-side
 * through RLS so the browser only ever sees this tenant's rows.
 */
export default async function AssistantPage({ searchParams }: PageProps<'/assistant'>) {
  const { lead: leadParam, property: propertyParam } = await searchParams;

  const resolved = await getAgentContext();
  if (!resolved.ok) {
    if (resolved.error === 'auth') redirect('/auth/login');
    return (
      <main style={{ maxWidth: 760, margin: '48px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
        <Nav />
        <h1 style={{ marginTop: 0 }}>Assistant IA</h1>
        <p>Aucun espace de travail n’est associé à ce compte, l’assistant n’a donc aucune donnée à analyser.</p>
        <p>
          <Link href="/account">Voir mon compte</Link>
        </p>
      </main>
    );
  }
  const ctx = resolved.context;

  const [leadsRes, propsRes] = await Promise.all([
    ctx.supabase.from('leads').select('id, name, email').order('name').limit(100),
    ctx.supabase.from('properties').select('id, address, city').order('city').limit(100),
  ]);

  const leads: PickerItem[] = ((leadsRes.data ?? []) as { id: string; name: string; email: string }[]).map((l) => ({
    type: 'lead',
    id: l.id,
    label: l.name,
    hint: l.email,
  }));
  const properties: PickerItem[] = (
    (propsRes.data ?? []) as { id: string; address: string; city: string }[]
  ).map((p) => ({ type: 'property', id: p.id, label: p.address, hint: p.city }));

  // /assistant?lead=… and ?property=… let the lead and property screens open
  // the assistant with the record already attached.
  const leadId = Array.isArray(leadParam) ? leadParam[0] : leadParam ?? '';
  const propertyId = Array.isArray(propertyParam) ? propertyParam[0] : propertyParam ?? '';
  const preset = [
    ...leads.filter((l) => l.id === leadId),
    ...properties.filter((p) => p.id === propertyId),
  ];

  const configured = Boolean(process.env.ANTHROPIC_API_KEY);

  return (
    <main style={{ maxWidth: 900, margin: '32px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Nav />
      <h1 style={{ marginTop: 0, marginBottom: 4 }}>Assistant IA</h1>
      <p style={{ marginTop: 0, color: '#555' }}>
        Connecté à vos données Haven · espace <strong>{ctx.tenantName}</strong> · rôle{' '}
        {ctx.role === 'owner' ? 'propriétaire' : ctx.role === 'editor' ? 'éditeur' : 'lecteur'}
      </p>

      {configured ? null : (
        <p role="alert" style={{ background: '#fff4f4', border: '1px solid #f0c0c0', borderRadius: 8, padding: 12 }}>
          L’assistant n’est pas configuré : ajoutez <code>ANTHROPIC_API_KEY</code> aux variables d’environnement du
          serveur, puis redémarrez.
        </p>
      )}

      <AssistantChat
        userId={ctx.userId}
        canEdit={ctx.canEdit}
        configured={configured}
        leads={leads}
        properties={properties}
        preset={preset}
      />
    </main>
  );
}
