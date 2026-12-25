import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { readCriteria, writeCriteria } from '../../../core/listing-search';
import { translate } from '../../../core/i18n';
import { read } from '../../../lib/mls/alerts';
import { getAgentMls } from '../../../lib/mls/agent';
import { rows } from '../../../lib/mls/server';
import type { NormalizedListing } from '../../../lib/mls/types';
import { dateFmt, money } from '../../../lib/ui/format';
import { Ico } from '../../../lib/ui/icons';
import { Badge, Card } from '../../../lib/ui/primitives';

async function stopAlert(data: FormData): Promise<void> {
  'use server';
  const agent = await getAgentMls();
  if (!agent?.canEdit) return;
  rows(await agent.db.from('property_alerts').update({ active: false, unsubscribed_at: new Date().toISOString() }).eq('tenant_id', agent.tenant).eq('id', String(data.get('id') ?? '')));
  revalidatePath(`/leads/${String(data.get('lead') ?? '')}`);
}

/** MLS listings offered to this lead and their property alerts. Nothing when neither is used. */
export async function LeadMls({ leadId }: { leadId: string }) {
  const agent = await getAgentMls();
  if (!agent || (!agent.features.mls_connect && !agent.features.smart_matching)) return null;
  const { db, tenant } = agent;
  const [links, alertRows] = await Promise.all([
    db.from('lead_properties').select('listing_id').eq('tenant_id', tenant).eq('lead_id', leadId),
    db.from('property_alerts').select('id, query, active, created_at').eq('tenant_id', tenant).eq('lead_id', leadId).order('created_at', { ascending: false }).limit(10),
  ]);
  const ids = rows<{ listing_id: string }[]>(links).map((x) => x.listing_id);
  const alerts = rows<{ id: string; query: string; active: boolean; created_at: string }[]>(alertRows);
  if (!ids.length && !alerts.length) return null;
  const listings = ids.length ? rows<{ id: string; config_id: string; listing_key: string; data: NormalizedListing | null }[]>(await db.from('mls_listings').select('id, config_id, listing_key, data').in('id', ids)) : [];
  const hits = alerts.length ? rows<{ alert_id: string }[]>(await db.from('property_alert_hits').select('alert_id').in('alert_id', alerts.map((a) => a.id)).eq('is_new', true).limit(1000)) : [];
  return (
    <Card title="MLS et alertes">
      {listings.map((l) => (
        <Link className="list-row link-row" key={l.id} href={`/properties/mls/${encodeURIComponent(l.listing_key)}`}>
          <span className="thumb"><Ico name="building" /></span>
          <div className="grow"><strong>{l.data?.address ?? (l.data ? 'Adresse non communiquée' : 'Annonce indisponible')}</strong><div className="muted small">{l.data ? `${money(l.data.price, agent.links.find((x) => x.config.id === l.config_id)?.config.currency ?? agent.locale.currency)} · ${l.data.city}` : 'Retirée du MLS ou à resynchroniser'}</div></div>
          <Badge tone="purple">MLS</Badge>
        </Link>
      ))}
      {alerts.map((a) => (
        <div className="list-row" key={a.id}>
          <span className="thumb"><Ico name="bell" /></span>
          <div className="grow"><strong>{writeCriteria(readCriteria(read(a.query))).map(([key, value]) => `${LABELS[key] ?? key} ${translate('fr', value)}`).join(' · ') || 'Tous les biens'}</strong>
            <div className="muted small">Depuis le {dateFmt(a.created_at)} · {hits.filter((h) => h.alert_id === a.id).length} nouveau(x) bien(s) trouvé(s)</div></div>
          <Badge tone={a.active ? 'green' : 'gray'}>{a.active ? 'Active' : 'Arrêtée'}</Badge>
          {a.active && agent.canEdit ? <form action={stopAlert}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="lead" value={leadId} /><button className="btn ghost">Arrêter</button></form> : null}
        </div>
      ))}
    </Card>
  );
}
const LABELS: Record<string, string> = { transaction: '', lieu: 'à', type: '', prix_min: 'dès', prix_max: 'jusqu’à', chambres: 'chambres min.', bains: 'bains min.', surface: 'surface min.', equip: 'avec' };
