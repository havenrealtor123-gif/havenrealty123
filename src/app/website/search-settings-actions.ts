'use server';

import { redirect } from 'next/navigation';
import { canPublish, getAgentMls } from '../../lib/mls/agent';
import { DEFAULT_SETTINGS, idxLink, type SiteMode, type SiteSettings } from '../../lib/mls/market';
import { rows } from '../../lib/mls/server';

export async function saveSearchSettings(data: FormData): Promise<void> {
  const agent = await getAgentMls();
  if (!agent) redirect('/auth/login');
  if (!agent.canEdit) redirect('/website?tab=recherche');
  const { db, tenant, features } = agent;
  const before = { ...DEFAULT_SETTINGS, ...(rows<SiteSettings | null>(await db.from('mls_site_settings').select('site_mode, search_form, alerts, auto_publish').eq('tenant_id', tenant).maybeSingle()) ?? {}) };
  // A setting whose module is closed cannot be changed, and keeps its value.
  const wanted = (['idx', 'idx_only'] as SiteMode[]).find((mode) => mode === data.get('site_mode'));
  rows(await db.from('mls_site_settings').upsert({
    tenant_id: tenant,
    site_mode: wanted && features.idx_connect && (await idxLink(db, tenant)) ? wanted : 'standard',
    search_form: features.property_search ? data.get('search_form') === 'on' : before.search_form,
    alerts: features.smart_matching ? data.get('alerts') === 'on' : before.alerts,
    auto_publish: agent.links.some((link) => link.connection && canPublish(link.config)) && data.get('auto_publish') === 'on',
  }, { onConflict: 'tenant_id' }));
  redirect('/website?tab=recherche&ok=search');
}
