// node tests/mls-rollback.mjs — the MLS rollback brings the schema back exactly and keeps the manual data.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const NAMES = ['20261228000100_mls_connect.sql', '20261229000100_idx_hardening.sql'], NAME = NAMES[0], read = (f) => fs.readFileSync(new URL(`../supabase/${f}`, import.meta.url), 'utf8');
const db = new PGlite(), rows = async (sql) => (await db.query(sql)).rows;
await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
  create table auth.users(id uuid primary key, email text, created_at timestamptz default now(), raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
  create function auth.role() returns text language sql stable as $$ select current_user::text $$;
  create schema storage; create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects(id uuid, bucket_id text, name text); alter table storage.objects enable row level security;
  create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1,'/') $$;`);
for (const f of fs.readdirSync(new URL('../supabase/migrations/', import.meta.url)).filter((f) => f.endsWith('.sql') && f < NAME).sort()) await db.exec(read(`migrations/${f}`));
const A = '11111111-1111-4111-8111-111111111111', U = '33333333-3333-4333-8333-333333333333';
await db.exec(`insert into auth.users(id,email,raw_app_meta_data) values ('${U}','a@example.com','{"haven_skip_auto_tenant":true}'); insert into tenants(id,name) values ('${A}','A'); insert into tenant_members values ('${A}','${U}','owner');
  insert into properties(tenant_id,id,address,city,status,transaction,published,price) values ('${A}','x','1 rue','Conakry','Actif','Vente',true,100);`);
const schema = async () => ({
  columns: await rows("select table_name, column_name, data_type, column_default, is_nullable from information_schema.columns where table_schema='public' order by 1,2"),
  functions: await rows("select p.oid::regprocedure::text f, replace(prosrc, chr(13), '') src, prosecdef, coalesce(proacl::text,'') acl from pg_proc p where pronamespace='public'::regnamespace order by 1"),
  policies: await rows("select tablename, policyname, qual, with_check from pg_policies where schemaname='public' order by 1,2"),
  constraints: await rows("select conrelid::regclass::text t, conname, pg_get_constraintdef(oid) d from pg_constraint where connamespace='public'::regnamespace order by 1,2"),
  indexes: await rows("select indexname, indexdef from pg_indexes where schemaname='public' order by 1"),
  triggers: await rows("select tgrelid::regclass::text t, tgname from pg_trigger where not tgisinternal order by 1,2"),
});
const data = () => rows('select * from properties order by id');
const before = await schema(), kept = await data();
for (let i = 0; i < 2; i++) {
  await db.exec(read(`migrations/${NAME}`));
  await db.exec(`insert into mls_configs(id,name,mode,tenants) values ('55555555-5555-4555-8555-555555555555','Démo','demo',array['${A}'::uuid]);
    insert into mls_connections(id,config_id,tenant_id,user_id,status) values ('66666666-6666-4666-8666-666666666666','55555555-5555-4555-8555-555555555555','${A}','${U}','active');
    insert into properties(tenant_id,id,address,city,status,transaction,price,source,mls_connection_id) values ('${A}','mls-1','2 rue','Conakry','Actif','Vente',5,'demo','66666666-6666-4666-8666-666666666666');`);
  const first = await schema(), listings = await data();
  await db.exec(read(`migrations/${NAMES[1]}`));
  await db.exec(`insert into mls_site_settings(tenant_id,site_mode) values ('${A}','idx_only'); select mls_take_public_quota('55555555-5555-4555-8555-555555555555','v');`);
  await db.exec(read(`rollback/${NAMES[1]}`));
  assert.deepEqual(await schema(), first); assert.deepEqual(await data(), listings);
  assert.equal((await rows('select site_mode from mls_site_settings'))[0].site_mode, 'idx');
  await db.exec(read(`rollback/${NAME}`));
  assert.deepEqual(await schema(), before); assert.deepEqual(await data(), kept);
}
console.log('PASS: rollback restores the schema (columns, functions, rights, policies, constraints, indexes, triggers) and keeps manual data; migration can be applied again.');
await db.close();
