'use server';

import { createHmac } from 'node:crypto';
import { headers } from 'next/headers';
import { marketKey, openListing, siteSearch } from '../../../lib/mls/market';
import { createAdminClient } from '../../../lib/supabase/admin';
import { translate } from '../../../core/i18n';
import { browserLang } from './lang';
import { REASONS, SELLER_REASONS } from '../../../core/micropage';

export type RequestResult = { ok: boolean; text: string };
const fail = (text: string): RequestResult => ({ ok: false, text });
const SENT: RequestResult = { ok: true, text: 'Votre demande a bien été envoyée. Votre agent vous répondra rapidement.' };

/**
 * Micropage popups ("Programmer une visite", "Me contacter"). The lead, inquiry
 * and task are created by haven_public_contact, as for the website models; this
 * wrapper adds the reason or slot, the consent and a per-visitor limit.
 */
export async function submitRequest(formData: FormData): Promise<RequestResult> {
  const [lang, result] = await Promise.all([browserLang(), handle(formData)]);
  return { ...result, text: translate(lang, result.text) };
}

async function handle(formData: FormData): Promise<RequestResult> {
  const field = (name: string, max: number) => String(formData.get(name) ?? '').trim().slice(0, max);
  const tenant = field('tenant', 36);
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(tenant)) return fail('Envoi impossible. Rechargez la page.');

  // Bots fill the hidden field or answer instantly: pretend it worked, store nothing.
  if (field('website', 10) || Number(field('elapsed', 12)) < 1500) return SENT;

  const visit = field('form', 10) === 'visite';
  const name = field('name', 120);
  const email = field('email', 160);
  const phone = field('phone', 40);
  const message = field('message', 1500);
  if (!name || !message) return fail('Renseignez votre nom et votre message.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Vérifiez votre adresse e-mail.');
  if (phone.replace(/\D/g, '').length < 6) return fail('Vérifiez votre numéro de téléphone.');
  if (formData.get('consent') !== 'on') return fail('Votre accord est nécessaire pour traiter la demande.');

  const extra: Record<string, string> = { channel: 'micropage', consentAt: new Date().toISOString() };
  let kind = 'Contact';
  if (visit) {
    kind = 'Visite';
    const date = field('date', 10);
    const time = field('time', 5);
    const day = Date.parse(`${date}T12:00:00Z`);
    // One day of tolerance, as the visitor may be in another time zone.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(day) || day < Date.now() - 36 * 3600_000) return fail('Choisissez une date à venir.');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return fail('Choisissez une heure valide.');
    extra.visitDate = date;
    extra.visitTime = time;
  } else {
    const reason = field('reason', 20);
    if (!(REASONS as readonly string[]).includes(reason)) return fail('Choisissez un motif.');
    extra.reason = reason;
    if (SELLER_REASONS.includes(reason)) kind = 'Vente / estimation';
  }

  const incoming = await headers();
  const address = incoming.get('x-real-ip') || incoming.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  // Only a keyed fingerprint is stored, for one day; never the IP address.
  const visitor = createHmac('sha256', process.env.SUPABASE_SECRET_KEY ?? '').update(address).digest('hex').slice(0, 32);

  const admin = createAdminClient();
  if (visit) {
    const { data } = await admin.rpc('haven_public_site_meta', { target: tenant });
    if ((data as { visits?: boolean } | null)?.visits === false) return fail('Les demandes de visite sont désactivées.');
  }
  // A listing of another agency is not one of the agent's properties: only its number is noted.
  const wanted = field('property', 110), key = marketKey(wanted);
  let about = '';
  if (key) {
    const listing = await openListing(admin, (await siteSearch(admin, tenant)).idx, key);
    if (!listing) return fail('Ce bien n’est plus disponible');
    about = `\n\nAnnonce MLS n° ${listing.number}`;
    extra.mlsNumber = listing.number;
    extra.mlsKey = key;
  }
  const { data, error } = await admin.rpc('haven_public_request', {
    target: tenant, visitor, contact_name: name, contact_email: email, message: message + about, contact_phone: phone,
    property: key ? null : wanted.slice(0, 100) || null, kind, extra,
  });
  if (error) return fail('Envoi impossible pour le moment. Réessayez ou appelez directement votre agent.');
  if (data === 'limited') return fail('Vous avez déjà envoyé plusieurs demandes. Réessayez dans une heure.');
  return SENT;
}
