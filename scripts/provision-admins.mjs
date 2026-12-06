/**
 * Provision Haven platform admin accounts — idempotent, re-runnable.
 *
 * Run:  node --env-file=.env.local scripts/provision-admins.mjs
 *
 * What it guarantees:
 *   1. alphadiallo6622@gmail.com is the one and only Super Admin.
 *      - If the Auth user is missing, it is created (requires SUPERADMIN_PASSWORD).
 *      - If SUPERADMIN_PASSWORD is set, the password is (re)set to it; otherwise
 *        the existing password is left untouched. No password is ever hard-coded.
 *   2. No other platform_members row keeps the 'superadmin' role (extras are
 *      demoted to 'support').
 *   3. admin@haven.example is never a Super Admin. It is given the standard
 *      'support' role. It is only *created* when ADMIN_HAVEN_PASSWORD is set
 *      (otherwise left as-is / absent, so no account is silently created).
 *
 * Secrets: passwords come only from environment variables, never from code,
 * and are never printed.
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in the environment.');
  process.exit(1);
}
const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

const SUPER_EMAIL = 'alphadiallo6622@gmail.com';
const ADMIN_EMAIL = 'admin@haven.example';

async function findUser(email) {
  const target = email.toLowerCase();
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const match = data.users.find((u) => (u.email || '').toLowerCase() === target);
    if (match) return match;
    if (data.users.length < 200) return null;
  }
}

async function setRole(userId, role, name) {
  const { error } = await db
    .from('platform_members')
    .upsert({ user_id: userId, role, name, status: 'Actif' }, { onConflict: 'user_id' });
  if (error) throw error;
}

// ---- 1. Super Admin -------------------------------------------------------
let superUser = await findUser(SUPER_EMAIL);
if (!superUser) {
  const pw = process.env.SUPERADMIN_PASSWORD;
  if (!pw) {
    console.error(`${SUPER_EMAIL} is not in Auth and SUPERADMIN_PASSWORD is unset — cannot create it.`);
    process.exit(1);
  }
  const { data, error } = await db.auth.admin.createUser({ email: SUPER_EMAIL, password: pw, email_confirm: true });
  if (error) throw error;
  superUser = data.user;
  console.log(`Created Auth user ${SUPER_EMAIL}.`);
} else if (process.env.SUPERADMIN_PASSWORD) {
  const { error } = await db.auth.admin.updateUserById(superUser.id, { password: process.env.SUPERADMIN_PASSWORD });
  if (error) throw error;
  console.log(`${SUPER_EMAIL}: password reset from SUPERADMIN_PASSWORD.`);
} else {
  console.log(`${SUPER_EMAIL}: exists; password left unchanged (set SUPERADMIN_PASSWORD to rotate it).`);
}
await setRole(superUser.id, 'superadmin', 'Alpha Diallo');
console.log(`${SUPER_EMAIL} → superadmin.`);

// ---- 2. Exactly one Super Admin ------------------------------------------
{
  const { data, error } = await db.from('platform_members').select('user_id').eq('role', 'superadmin');
  if (error) throw error;
  for (const row of data) {
    if (row.user_id !== superUser.id) {
      const { error: e2 } = await db.from('platform_members').update({ role: 'support' }).eq('user_id', row.user_id);
      if (e2) throw e2;
      console.log(`Demoted extra superadmin ${row.user_id} → support.`);
    }
  }
}

// ---- 3. admin@haven.example is a standard (support) admin, never super ----
let adminUser = await findUser(ADMIN_EMAIL);
if (!adminUser && process.env.ADMIN_HAVEN_PASSWORD) {
  const { data, error } = await db.auth.admin.createUser({
    email: ADMIN_EMAIL,
    password: process.env.ADMIN_HAVEN_PASSWORD,
    email_confirm: true,
  });
  if (error) throw error;
  adminUser = data.user;
  console.log(`Created ${ADMIN_EMAIL}.`);
}
if (adminUser) {
  const { data: existing, error } = await db
    .from('platform_members')
    .select('role')
    .eq('user_id', adminUser.id)
    .maybeSingle();
  if (error) throw error;
  if (!existing || existing.role === 'superadmin') {
    await setRole(adminUser.id, 'support', 'Admin Haven');
    console.log(`${ADMIN_EMAIL} → support${existing ? ' (removed superadmin)' : ''}.`);
  } else {
    console.log(`${ADMIN_EMAIL}: kept existing non-super role '${existing.role}'.`);
  }
} else {
  console.log(`${ADMIN_EMAIL}: absent (set ADMIN_HAVEN_PASSWORD to create it as a support admin).`);
}

// ---- Report ---------------------------------------------------------------
const { data: members, error: mErr } = await db.from('platform_members').select('user_id,role,name,status');
if (mErr) throw mErr;
console.log(`\nplatform_members (${members.length}):`);
for (const m of members) console.log(`  ${m.role.padEnd(10)} ${m.name || '—'} [${m.status}]`);
console.log('\nDone.');
