import { createHmac } from 'node:crypto';
import { headers } from 'next/headers';

/** A keyed fingerprint of the visitor, for hourly limits: the IP address itself is never stored. */
export async function visitorKey(): Promise<string> {
  const incoming = await headers();
  const address = incoming.get('x-real-ip') || incoming.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  return createHmac('sha256', process.env.SUPABASE_SECRET_KEY ?? '').update(address).digest('hex').slice(0, 32);
}
