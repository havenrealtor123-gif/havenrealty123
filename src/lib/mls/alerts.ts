// HAVEN Smart Matching: compares the visitors' saved searches with what is online.
import { readCriteria, searchListings } from '../../core/listing-search';
import type { MicropageListing } from '../../core/micropage';
import type { Lang } from '../../core/i18n';
import { localeFrom } from '../ui/format';
import { isMlsId } from './convert';
import type { Db } from './flags';
import { searchMarket, siteSearch, toMarket } from './market';
import { log, rows } from './server';
import { MlsError } from './types';

type Alert = { id: string; tenant_id: string; lead_id: string; query: string; lang: Lang; token: string; checked_at: string | null };
const EVERY = 15 * 60_000;
/** Tasks and history are read by the AI assistant: no MLS content goes there. */
const MLS_LABEL = 'une annonce MLS';

export const mailReady = () => Boolean(process.env.RESEND_API_KEY && process.env.HAVEN_MAIL_FROM && process.env.HAVEN_SITE_ORIGIN);

/** https://resend.com/docs/api-reference/emails/send-email — only used once configured. */
async function sendMail(to: string, subject: string, text: string, stop: string): Promise<boolean> {
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.HAVEN_MAIL_FROM, to: [to], subject, text, headers: { 'List-Unsubscribe': `<${stop}>` } }), signal: AbortSignal.timeout(10_000),
    });
    return response.ok;
  } catch { return false; }
}

export async function runAlerts(db: Db, { only, budgetMs = 15_000 }: { only?: string; budgetMs?: number } = {}): Promise<{ checked: number; found: number }> {
  const deadline = Date.now() + budgetMs, out = { checked: 0, found: 0 };
  let query = db.from('property_alerts').select('id, tenant_id, lead_id, query, lang, token, checked_at').eq('active', true);
  query = only ? query.eq('id', only) : query.or(`checked_at.is.null,checked_at.lt.${new Date(Date.now() - EVERY).toISOString()}`);
  const due = rows<Alert[]>(await query.order('checked_at', { nullsFirst: true }).limit(200));
  const sites = new Map<string, Promise<Awaited<ReturnType<typeof load>>>>();
  const load = async (tenant: string) => {
    const [site, listings, place] = await Promise.all([siteSearch(db, tenant), db.rpc('haven_public_search_listings', { target: tenant }), db.rpc('haven_public_locale', { target: tenant })]);
    const locale = rows<{ currency?: string; country?: string } | null>(place);
    return { site, listings: rows<MicropageListing[]>(listings) ?? [], locale: localeFrom(locale?.currency, locale?.country) };
  };
  for (const alert of due) {
    if (Date.now() > deadline) break;
    if (!sites.has(alert.tenant_id)) sites.set(alert.tenant_id, load(alert.tenant_id));
    try {
      const { site, listings, locale } = await sites.get(alert.tenant_id)!;
      if (!site.features.smart_matching) continue;
      const started = new Date().toISOString(), first = !alert.checked_at;
      const criteria = readCriteria(read(alert.query));
      const refs = searchListings(site.only ? [] : listings, criteria, locale.unit, alert.lang).map((l) => ({ ref: l.id, label: isMlsId(l.id) ? MLS_LABEL : `${l.address ?? (l.neighborhood || l.type)}, ${l.city}` }));
      if (site.idx) try {
        // Only what has changed since the last check; the first time, the newest ones.
        const { items } = await searchMarket(db, site.idx, toMarket(criteria, alert.lang === 'fr'), { skip: 0, limit: 25, ...(first ? {} : { since: alert.checked_at! }) });
        refs.push(...items.map((l) => ({ ref: `mls:${l.key}`, label: MLS_LABEL })));
      } catch (error) { if (!(error instanceof MlsError)) throw error; if (error.kind !== 'unsupported') continue; }
      if (refs.length) {
        const added = rows<{ listing_ref: string }[]>(await db.from('property_alert_hits')
          .upsert(refs.map(({ ref }) => ({ alert_id: alert.id, listing_ref: ref, is_new: !first })), { onConflict: 'alert_id,listing_ref', ignoreDuplicates: true }).select('listing_ref'));
        const news = refs.filter(({ ref }) => added.some((row) => row.listing_ref === ref));
        if (!first && news.length) { await notify(db, alert, news.map((n) => n.label)); out.found += news.length; }
      }
      rows(await db.from('property_alerts').update({ checked_at: started }).eq('id', alert.id));
      out.checked++;
    } catch (error) {
      await log(db, { level: 'error', event: 'alert.error', message: error instanceof Error ? error.message : '' });
    }
  }
  return out;
}

/** The query as saved, a repeated key becoming a list. */
export function read(query: string): Record<string, string | string[]> {
  const params = new URLSearchParams(query);
  return Object.fromEntries([...new Set(params.keys())].map((key) => { const all = params.getAll(key); return [key, all.length > 1 ? all : all[0]]; }));
}

/** The agent gets a task and a line in the lead's history; the visitor an email, if a mail service is set up. */
async function notify(db: Db, alert: Alert, labels: string[]): Promise<void> {
  const lead = rows<{ name: string; email: string; details: Record<string, unknown> | null } | null>(await db.from('leads').select('name, email, details').eq('tenant_id', alert.tenant_id).eq('id', alert.lead_id).maybeSingle());
  if (!lead) return;
  const what = labels.length === 1 ? labels[0] : `${labels.length} biens`;
  let sent = false;
  if (mailReady()) {
    const origin = process.env.HAVEN_SITE_ORIGIN!.replace(/\/+$/, ''), stop = `${origin}/alertes/${alert.token}`;
    const link = `${origin}/vitrine/${alert.tenant_id}?view=properties&${alert.query}`;
    sent = alert.lang === 'en'
      ? await sendMail(lead.email, 'New listings match your search', `Hello ${lead.name},\n\n${labels.length} new listing(s) match your search:\n${link}\n\nStop these emails: ${stop}`, stop)
      : await sendMail(lead.email, 'De nouveaux biens correspondent à votre recherche', `Bonjour ${lead.name},\n\n${labels.length} nouveau(x) bien(s) correspondent à votre recherche :\n${link}\n\nNe plus recevoir ces e-mails : ${stop}`, stop);
    if (sent) await db.from('property_alert_hits').update({ emailed_at: new Date().toISOString() }).eq('alert_id', alert.id).eq('is_new', true).is('emailed_at', null);
  }
  const text = `Alerte immobilière : ${what} correspond${labels.length > 1 ? 'ent' : ''} à sa recherche${sent ? ' (e-mail envoyé)' : ''}`;
  const history = Array.isArray(lead.details?.history) ? lead.details.history : [];
  await db.from('leads').update({ details: { ...lead.details, history: [...history, { text, at: new Date().toISOString() }] } }).eq('tenant_id', alert.tenant_id).eq('id', alert.lead_id);
  rows(await db.from('tasks').insert({ tenant_id: alert.tenant_id, lead_id: alert.lead_id, title: `Proposer ${what} à ${lead.name}`.slice(0, 160), due: new Date().toISOString().slice(0, 10) }));
}
