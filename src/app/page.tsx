import { redirect } from 'next/navigation';
import { createClient } from '../lib/supabase/server';
import { Surface } from '../components/surface';

/**
 * Landing route.
 *
 * Signed-in users are sent straight to the real CRM (their working screen),
 * so the rule-based demo prototype is never reached by accident. Anonymous
 * visitors still get the public demo surface, unchanged — which keeps the
 * prototype's pixel tests (tests/workflows.spec.ts) valid.
 */
export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) redirect('/leads');

  return <Surface page="index" />;
}
