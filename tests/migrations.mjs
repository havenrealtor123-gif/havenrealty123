// node tests/migrations.mjs — replays EVERY migration on an in-memory Postgres
// (tests/database.mjs only covers the first one) and pins the public contract
// of the existing storefront. No network, no production access.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const a = '11111111-1111-4111-8111-111111111111';
const b = '22222222-2222-4222-8222-222222222222';
const owner = '33333333-3333-4333-8333-333333333333';
const other = '44444444-4444-4444-8444-444444444444';
const db = new PGlite();
const rows = async (sql, params) => (await db.query(sql, params)).rows;
const as = async (role, user = '') => {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
  if (role) await db.exec(`set role ${role}`);
};

try {
  // Minimal equivalents of what Supabase provides.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, email text, created_at timestamptz default now(),
      raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
    create function auth.role() returns text language sql stable as $$ select current_user::text $$;
    grant usage on schema auth to anon, authenticated, service_role;
    create schema storage;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid, bucket_id text, name text);
    alter table storage.objects enable row level security;
    create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1,'/') $$;
  `);
  const folder = new URL('../supabase/migrations/', import.meta.url);
  const files = (await fs.readdir(folder)).filter((name) => name.endsWith('.sql')).sort();
  for (const file of files) {
    try { await db.exec(await fs.readFile(new URL(file, folder), 'utf8')); }
    catch (error) { throw new Error(`${file}: ${error.message}`); }
  }
  console.log(`PASS: ${files.length} migrations replayed in order.`);

  await db.exec(`
    insert into auth.users(id,email,raw_app_meta_data) values
      ('${owner}','a@example.com','{"haven_skip_auto_tenant":true}'), ('${other}','b@example.com','{"haven_skip_auto_tenant":true}');
    insert into tenants(id,name) values ('${a}','Agence A'),('${b}','Agence B');
    insert into tenant_members values ('${a}','${owner}','owner'),('${b}','${other}','owner');
    insert into sites(tenant_id,slug,enabled) values ('${a}','agence-a',true),('${b}','agence-b',true);
    insert into properties(tenant_id,id,address,city,status,published,transaction,price) values
      ('${a}','pub','1 rue A','Conakry','Actif',true,'Vente',100),
      ('${a}','draft','2 rue A','Conakry','Brouillon',false,'Vente',100),
      ('${a}','sold','3 rue A','Conakry','Vendu',false,'Vente',100),
      ('${b}','other','1 rue B','Douala','Actif',true,'Location',50);
  `);

  // Contract the five existing models rely on.
  await as('anon');
  const listing = await rows('select * from haven_public_listings($1)', [a]);
  assert.deepEqual(listing.map((p) => p.id), ['pub']);
  assert.deepEqual(Object.keys(listing[0]), ['id','address','city','transaction','price','surface','bedrooms','type','description']);
  assert.equal(listing[0].address, '1 rue A');
  const [{ meta }] = await rows('select haven_public_site_meta($1) as meta', [a]);
  assert.deepEqual(Object.keys(meta).sort(), ['accent','agentPhoto','background','bio','city','contact','email','font','foreground','heroImage','heroVideo','layout','logo','name','phone','sections','sellers','seoDescription','seoTitle','showEmail','showPhone','tagline','title','visits']);
  assert.equal(meta.layout, 'prestige');
  await assert.rejects(rows('select * from properties'), /permission denied/);
  await assert.rejects(rows('select * from leads'), /permission denied/);
  console.log('PASS: public listings and site identity unchanged; private tables closed to visitors.');

  const contact = (email, property) => rows('select haven_public_contact($1,$2,$3,$4,$5,$6,$7)', [a, 'Awa', email, 'Bonjour', '+224600', property, 'Visite']);
  await contact('Awa@Example.com', 'pub');
  await contact('awa@example.com', 'other'); // another agency's listing must be ignored
  await as('');
  const leads = await rows('select tenant_id, email, source from leads');
  assert.deepEqual(leads, [{ tenant_id: a, email: 'awa@example.com', source: 'Vitrine' }]);
  assert.deepEqual((await rows('select property_id from inquiries order by created_at, property_id nulls last')).map((i) => i.property_id).sort(), ['pub', null].sort());
  assert.equal((await rows('select * from tasks')).length, 2);
  console.log('PASS: contact form — source "Vitrine", one lead per email, history kept, foreign listing ignored.');

  await as('authenticated', other);
  assert.equal((await rows('select * from leads')).length, 0);
  assert.deepEqual((await rows('select id from properties')).map((p) => p.id), ['other']);
  assert.equal((await rows(`update properties set price=1 where tenant_id='${a}' returning id`)).length, 0);
  console.log('PASS: strict isolation between agents.');
  await as('');
  assert.equal((await rows("select 1 from template_versions where status='published'")).length, 5);
  console.log('PASS: five published website models.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally { await db.close(); }
