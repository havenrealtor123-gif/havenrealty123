import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { translate } from '../../../core/i18n';
import { createAdminClient } from '../../../lib/supabase/admin';
import { browserLang } from '../../vitrine/[tenant]/lang';

export const metadata: Metadata = { title: 'Alertes — Haven', referrer: 'same-origin' };
const TOKEN = /^[0-9a-f]{64}$/;

async function stop(data: FormData): Promise<void> {
  'use server';
  const token = String(data.get('token') ?? '');
  if (!TOKEN.test(token)) redirect('/');
  await createAdminClient().from('property_alerts').update({ active: false, unsubscribed_at: new Date().toISOString() }).eq('token', token).eq('active', true);
  redirect(`/alertes/${token}`);
}

/** Link of the alert emails. A button, because mail filters open links by themselves. */
export default async function StopAlertPage({ params }: PageProps<'/alertes/[token]'>) {
  const { token } = await params;
  const lang = await browserLang(), tr = (text: string) => translate(lang, text);
  const { data } = TOKEN.test(token) ? await createAdminClient().from('property_alerts').select('active').eq('token', token).maybeSingle() : { data: null };
  return (
    <main lang={lang} style={{ maxWidth: 520, margin: '12vh auto', padding: 24, font: '16px/1.6 system-ui' }}>
      <h1 style={{ fontSize: 26 }}>{tr('Alertes immobilières')}</h1>
      {!data ? <p>{tr('Cette alerte n’existe plus.')}</p> : data.active ? (
        <form action={stop}><p>{tr('Vous ne recevrez plus de message pour cette recherche.')}</p><input type="hidden" name="token" value={token} /><button style={{ marginTop: 16, padding: '12px 20px', border: 0, borderRadius: 10, background: '#202832', color: '#fff', font: 'inherit' }}>{tr('Arrêter cette alerte')}</button></form>
      ) : <p role="status">{tr('Cette alerte est arrêtée.')}</p>}
    </main>
  );
}
