'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getAgentMls } from '../../../lib/mls/agent';
import { getMarketListing } from '../../../lib/mls/market';
import { rows } from '../../../lib/mls/server';
import { stored } from '../../../lib/mls/sync';
import { MlsError } from '../../../lib/mls/types';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const text = (data: FormData, name: string, max: number) => String(data.get(name) ?? '').trim().slice(0, max);

async function editor() {
  const agent = await getAgentMls();
  if (!agent) redirect('/auth/login');
  if (!agent.canEdit || !agent.features.mls_explorer) redirect('/properties');
  return agent;
}

/** Follow a listing: one copy, read again from the MLS, never taken from the browser. */
async function follow(agent: Awaited<ReturnType<typeof editor>>, key: string): Promise<string> {
  if (!agent.active || !key) redirect('/properties/mls');
  const { config } = agent.active;
  let listing;
  try { listing = await getMarketListing(agent.db, agent.active, key); } catch (error) {
    if (error instanceof MlsError) redirect('/properties/mls?error=unavailable');
    throw error;
  }
  if (!listing) redirect('/properties/mls?error=gone');
  const { id } = rows<{ id: string }>(await agent.db.from('mls_listings').upsert(
    { config_id: config.id, scope: config.shared_catalog ? 'shared' : agent.tenant, mls_id: listing.mlsId, listing_key: listing.key, ...stored(config, listing) },
    { onConflict: 'config_id,scope,mls_id,listing_key' }).select('id').single());
  return id;
}

export async function saveListing(data: FormData): Promise<void> {
  const agent = await editor();
  const listing_id = await follow(agent, text(data, 'key', 100));
  rows(await agent.db.from('agent_mls_listings').upsert({ tenant_id: agent.tenant, user_id: agent.userId, listing_id }, { onConflict: 'tenant_id,user_id,listing_id', ignoreDuplicates: true }));
  revalidatePath('/properties', 'layout');
}

export async function forgetListing(data: FormData): Promise<void> {
  const agent = await editor(), id = text(data, 'id', 36);
  if (UUID.test(id)) rows(await agent.db.from('agent_mls_listings').delete().eq('tenant_id', agent.tenant).eq('user_id', agent.userId).eq('listing_id', id));
  revalidatePath('/properties', 'layout');
}

export async function saveNote(data: FormData): Promise<void> {
  const agent = await editor(), id = text(data, 'id', 36);
  if (UUID.test(id)) rows(await agent.db.from('agent_mls_listings').update({ note: text(data, 'note', 2000) }).eq('tenant_id', agent.tenant).eq('user_id', agent.userId).eq('listing_id', id));
  revalidatePath('/properties', 'layout');
}

export async function linkLead(data: FormData): Promise<void> {
  const agent = await editor(), lead_id = text(data, 'lead', 36);
  if (!UUID.test(lead_id)) return;
  const lead = rows<{ id: string } | null>(await agent.db.from('leads').select('id').eq('tenant_id', agent.tenant).eq('id', lead_id).maybeSingle());
  if (!lead) return;
  const listing_id = await follow(agent, text(data, 'key', 100));
  rows(await agent.db.from('lead_properties').upsert({ tenant_id: agent.tenant, lead_id, listing_id, created_by: agent.userId }, { onConflict: 'tenant_id,lead_id,listing_id', ignoreDuplicates: true }));
  revalidatePath('/properties', 'layout');
  revalidatePath(`/leads/${lead_id}`);
}

export async function unlinkLead(data: FormData): Promise<void> {
  const agent = await editor(), lead = text(data, 'lead', 36), id = text(data, 'id', 36);
  if (UUID.test(lead) && UUID.test(id)) rows(await agent.db.from('lead_properties').delete().eq('tenant_id', agent.tenant).eq('lead_id', lead).eq('listing_id', id));
  revalidatePath(`/leads/${lead}`);
  revalidatePath('/properties', 'layout');
}

export async function saveSearch(data: FormData): Promise<void> {
  const agent = await editor(), name = text(data, 'name', 80);
  if (name) rows(await agent.db.from('mls_saved_searches').insert({ tenant_id: agent.tenant, user_id: agent.userId, name, query: text(data, 'query', 2000) }));
  revalidatePath('/properties/mls');
}

export async function deleteSearch(data: FormData): Promise<void> {
  const agent = await editor(), id = text(data, 'id', 36);
  if (UUID.test(id)) rows(await agent.db.from('mls_saved_searches').delete().eq('tenant_id', agent.tenant).eq('user_id', agent.userId).eq('id', id));
  revalidatePath('/properties/mls');
}
