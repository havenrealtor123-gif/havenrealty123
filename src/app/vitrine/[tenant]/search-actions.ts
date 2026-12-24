'use server';

import { createHmac } from 'node:crypto';
import { headers } from 'next/headers';
import { after } from 'next/server';
import { redirect } from 'next/navigation';
import { translate } from '../../../core/i18n';
import { readCriteria, writeCriteria } from '../../../core/listing-search';
import { read, runAlerts } from '../../../lib/mls/alerts';
import { getMarketListing, siteSearch } from '../../../lib/mls/market';
import { MlsError } from '../../../lib/mls/types';
import { createAdminClient } from '../../../lib/supabase/admin';
import { browserLang } from './lang';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function person(data: FormData) {
  const field = (name: string, max: number) => String(data.get(name) ?? '').trim().slice(0, max);
  const tenant = field('tenant', 36);
  if (!UUID.test(tenant)) redirect('/');
  const incoming = await headers();
  const address = incoming.get('x-real-ip') || incoming.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  const name = `${field('first', 60)} ${field('last', 60)}`.trim(), email = field('email', 160);
  return {
    field, tenant, name, email, phone: field('phone', 40), bot: field('website', 10) !== '',
    valid: Boolean(field('first', 60) && field('last', 60)) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && data.get('consent') === 'on',
    // As for the micropage forms: a keyed fingerprint, never the IP address.
    visitor: createHmac('sha256', process.env.SUPABASE_SECRET_KEY ?? '').update(address).digest('hex').slice(0, 32),
  };
}

export async function createAlert(data: FormData): Promise<void> {
  const p = await person(data), lang = await browserLang(), db = createAdminClient();
  // Read again as criteria: whatever else was sent is dropped.
  const query = new URLSearchParams(writeCriteria(readCriteria(read(p.field('query', 2000))))).toString();
  const back = (status: string) => redirect(`/vitrine/${p.tenant}?view=properties&${query}&alerte=${status}#alerte`);
  if (p.bot) back('ok');
  if (!p.valid) back('champs');
  if (!(await siteSearch(db, p.tenant)).alerts) back('erreur');
  const consent = translate(lang, 'J’accepte que mes coordonnées et ma recherche soient conservées pour recevoir ces alertes. Je peux les arrêter à tout moment auprès de mon agent.');
  const { data: result, error } = await db.rpc('haven_public_alert', { target: p.tenant, visitor: p.visitor, contact_name: p.name, contact_email: p.email, contact_phone: p.phone, search: query, consent, language: lang });
  if (error) back('erreur');
  if (result === 'limited') back('limite');
  if (result === 'known') back('connue');
  // Notes what is online today: only later listings will count as new.
  after(() => runAlerts(db, { only: String(result) }).then(() => undefined));
  back('ok');
}

/** Visit request for a listing of the MLS that is not one of the agent's own. */
export async function requestMlsVisit(data: FormData): Promise<void> {
  const p = await person(data), db = createAdminClient(), key = p.field('key', 100);
  const back = (status: string) => redirect(`/vitrine/${p.tenant}?view=detail&mls=${encodeURIComponent(key)}&demande=${status}#demande`);
  if (p.bot) back('ok');
  const message = p.field('message', 1000);
  if (!p.valid || !message) back('champs');
  const { idx } = await siteSearch(db, p.tenant);
  if (!idx) back('erreur');
  let listing;
  try { listing = await getMarketListing(db, idx!, key); } catch (error) { if (!(error instanceof MlsError)) throw error; }
  if (!listing) back('erreur');
  const { data: result, error } = await db.rpc('haven_public_request', {
    target: p.tenant, visitor: p.visitor, contact_name: p.name, contact_email: p.email, contact_phone: p.phone, property: null, kind: 'Visite',
    message: `${message}\n\nAnnonce MLS n° ${listing!.number}`,
    extra: { channel: 'mls', mlsNumber: listing!.number, mlsKey: key, consentAt: new Date().toISOString() },
  });
  back(error ? 'erreur' : result === 'limited' ? 'limite' : 'ok');
}
