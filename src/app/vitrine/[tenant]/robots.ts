import type { Metadata } from 'next';
import { isMlsId } from '../../../lib/mls/convert';
import type { Db } from '../../../lib/mls/flags';
import { licensed, rows } from '../../../lib/mls/server';
import { siteSearch } from '../../../lib/mls/market';
import type { MlsConfig } from '../../../lib/mls/types';
import { one, type Search } from './micropage-data';

const PAGES = ['services', 'about', 'neighborhoods', 'projects', 'testimonials', 'blog', 'article', 'faq', 'contact', 'featured', 'properties', 'detail'];
const CLOSED: Pick<Metadata, 'robots' | 'alternates'> = { robots: { index: false, follow: false } };
/** Fictional agents created by scripts/seed-admin.mjs: never in a search engine. */
const DEMO = /^0a000000-0000-4000-8000-/i;

/**
 * Search engines index the agent's own pages. Pages that show MLS listings stay out
 * unless the licence allows it, and so do searches, previews and form answers:
 * an endless number of addresses, each one a request to the MLS.
 */
export async function robotsFor(db: Db, visitor: Db, tenant: string, sp: Search): Promise<Pick<Metadata, 'robots' | 'alternates'>> {
  // In doubt, not indexed; the page keeps its title.
  try { return await decide(db, visitor, tenant, sp); } catch (error) { console.error('robots', error); return CLOSED; }
}
/** `visitor`: haven_public_listings is granted to visitors, not to the server key. */
async function decide(db: Db, visitor: Db, tenant: string, sp: Search): Promise<Pick<Metadata, 'robots' | 'alternates'>> {
  const view = one(sp.view), id = one(sp.id), mls = one(sp.mls);
  const known = ['view', 'id', 'mls', ...(view === 'article' ? ['post'] : [])];
  if (Object.keys(sp).some((key) => !known.includes(key)) || (view && !PAGES.includes(view))) return CLOSED;
  if (DEMO.test(tenant) || (view === 'detail' && !id && !mls)) return CLOSED;

  const [site, online] = await Promise.all([siteSearch(db, tenant), visitor.rpc('haven_public_listings', { target: tenant })]);
  const listings = rows<{ id: string }[]>(online) ?? [];
  if (view === 'detail' && !mls && !listings.some((item) => item.id === id)) return CLOSED; // sold or withdrawn
  const shown = view === 'detail' ? Boolean(mls) || isMlsId(id) : (view === 'properties' && Boolean(site.idx)) || listings.some((item) => isMlsId(item.id));
  if (shown && !(await indexable(db, tenant, site.idx?.config))) return CLOSED;

  const query = new URLSearchParams(Object.entries({ view, id, mls }).filter(([, value]) => value));
  // Relative to the domain the visitor is on; the article keeps its own address.
  return { robots: { index: true, follow: true }, ...(view === 'article' ? {} : { alternates: { canonical: `/vitrine/${tenant}${query.size ? `?${query}` : ''}` } }) };
}

/** Every MLS connected to this site allows it in writing. */
async function indexable(db: Db, tenant: string, idx?: MlsConfig): Promise<boolean> {
  const connections = rows<{ config_id: string }[]>(await db.from('mls_connections').select('config_id').eq('tenant_id', tenant));
  const configs = connections.length ? rows<MlsConfig[]>(await db.from('mls_configs').select('*').in('id', [...new Set(connections.map((c) => c.config_id))])) : [];
  const all = idx ? [idx, ...configs] : configs;
  return all.length > 0 && all.every((config) => config.mode === 'live' && config.allow_indexing && licensed(config));
}
