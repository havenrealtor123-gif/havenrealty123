/**
 * Seed the Platform Admin demo accounts into Supabase — idempotent and
 * re-runnable. These are the three demo agents the prototype shipped with
 * (Alex Morgan, Sarah Wilson, David Miller) plus their demo invoices and
 * support tickets, so the admin dashboard shows familiar, related data.
 *
 * Run:  node --env-file=.env.local scripts/seed-admin.mjs
 *
 * Idempotency: every row has a fixed primary key and is upserted, so running
 * this twice never creates duplicates. Reference data (plans, integrations,
 * settings) is seeded by the migration, not here.
 */
import { createClient } from '@supabase/supabase-js';

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const CREATED = '2026-12-06T00:00:00Z';
const RENEWAL = '2027-01-05';

const agents = [
  { id: '0a000000-0000-4000-8000-000000000001', name: 'Alex Morgan', company: 'Morgan Realty', email: 'alex.morgan@example.com', city: 'Austin, TX', plan: 'Premium', status: 'Actif', subscription: 'Actif', slug: 'alex-morgan' },
  { id: '0a000000-0000-4000-8000-000000000002', name: 'Sarah Wilson', company: 'Wilson Properties', email: 'sarah.wilson@example.com', city: 'Miami, FL', plan: 'Standard', status: 'Essai', subscription: 'Essai', slug: 'wilson-properties' },
  { id: '0a000000-0000-4000-8000-000000000003', name: 'David Miller', company: 'Miller Realty', email: 'david.miller@example.com', city: 'Denver, CO', plan: 'Premium', status: 'Actif', subscription: 'Impayé', slug: 'miller-realty' },
];

const invoices = [
  { id: 'INV-DEMO-1001', tenant_id: agents[0].id, amount: 59, status: 'Payée', issued_at: '2026-12-06', due: RENEWAL },
  { id: 'INV-DEMO-1002', tenant_id: agents[2].id, amount: 59, status: 'Impayé', issued_at: '2026-12-06', due: '2026-12-06' },
];

const tickets = [
  { id: 'SUP-DEMO-1001', tenant_id: agents[0].id, subject: 'Configuration du domaine personnel', priority: 'Normale', status: 'Ouvert', notes: 'Demande de documentation DNS.' },
  { id: 'SUP-DEMO-1002', tenant_id: agents[2].id, subject: 'Échec de paiement', priority: 'Haute', status: 'En cours', notes: 'Contacter le client pour mettre à jour le moyen de paiement.' },
];

async function run() {
  for (const a of agents) {
    const active = a.status === 'Actif' || a.status === 'Essai';
    const t = await db.from('tenants').upsert({
      id: a.id, name: a.name, company: a.company, email: a.email, city: a.city,
      plan: a.plan, status: a.status, subscription: a.subscription, renewal: RENEWAL, active, created_at: CREATED,
    }, { onConflict: 'id' });
    if (t.error) throw new Error(`tenant ${a.name}: ${t.error.message}`);

    const s = await db.from('sites').upsert({ tenant_id: a.id, slug: a.slug, enabled: true }, { onConflict: 'tenant_id' });
    if (s.error) throw new Error(`site ${a.slug}: ${s.error.message}`);
    console.log(`agent ${a.name} (${a.company}) ✓`);
  }

  const inv = await db.from('invoices').upsert(invoices, { onConflict: 'id' });
  if (inv.error) throw new Error(`invoices: ${inv.error.message}`);
  console.log(`invoices: ${invoices.length} ✓`);

  const tk = await db.from('support_tickets').upsert(tickets, { onConflict: 'id' });
  if (tk.error) throw new Error(`tickets: ${tk.error.message}`);
  console.log(`tickets: ${tickets.length} ✓`);

  // Verify.
  const { count: tenantCount } = await db.from('tenants').select('id', { count: 'exact', head: true });
  const { data: seeded } = await db.from('tenants').select('name,company,plan,status,subscription').in('id', agents.map((a) => a.id));
  console.log(`\nVerification — total tenants: ${tenantCount}; demo agents present: ${seeded?.length}/3`);
  for (const r of seeded ?? []) console.log(`  ${r.company} · ${r.plan} · ${r.status}/${r.subscription}`);
  console.log('\nSeed complete.');
}

run().catch((e) => { console.error(e.message); process.exit(1); });
