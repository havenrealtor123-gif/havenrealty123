import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const a = '11111111-1111-4111-8111-111111111111';
const b = '22222222-2222-4222-8222-222222222222';
const user = '33333333-3333-4333-8333-333333333333';
const viewer = '44444444-4444-4444-8444-444444444444';
try {
  // Minimal equivalents for the platform roles and namespace provided by Supabase.
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    grant usage on schema auth to authenticated;
    create schema storage;
    create table storage.buckets(id text, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid, bucket_id text, name text);
    alter table storage.objects enable row level security;
    create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1,'/') $$;
    grant usage on schema storage to authenticated;
    grant select,insert,delete on storage.objects to authenticated;
  `);
  await db.exec(await fs.readFile(new URL('../supabase/migrations/20261204000100_haven.sql', import.meta.url), 'utf8'));
  await db.exec(`
    insert into auth.users values ('${user}'),('${viewer}');
    insert into tenants(id,name) values ('${a}','Agence A'),('${b}','Agence B');
    insert into tenant_members values ('${a}','${user}','owner'),('${a}','${viewer}','viewer');
    insert into sites(tenant_id,slug,draft) values ('${a}','agence-a','{"title":"Site A"}'),('${b}','agence-b','{"title":"Site B"}');
    insert into properties(tenant_id,id,address,city,status,published,transaction,price,private_details)
    values ('${a}','ap','Publique','Paris','Actif',true,'Vente',100,'{"secret":true}'),
           ('${a}','ad','Brouillon','Paris','Brouillon',false,'Vente',100,'{}'),
           ('${b}','bp','Privée','Lyon','Sous contrat',true,'Vente',100,'{}');
    set role authenticated;
    set request.jwt.claim.sub = '${user}';
  `);
  const query = async (sql, params) => (await db.query(sql, params)).rows;
  assert.deepEqual((await query('select id from tenants')).map(x => x.id), [a]);
  assert.deepEqual((await query('select id from properties order by id')).map(x => x.id), ['ad','ap']);
  await assert.rejects(query('insert into leads(tenant_id,name,email) values ($1,$2,$3)',[b,'X','x@example.com']), /row-level security/);
  await assert.rejects(query('update sites set suspended=true'), /permission denied/);
  await assert.rejects(query("select publish_haven_site($1,'luxury',1,$2,true)", [a,'{"title":"Site A"}']), /unavailable for this plan/);
  await assert.rejects(query("select publish_haven_site($1,'modern',1,$2,true)", [a,'{}']), /draft changed/);
  await query("select publish_haven_site($1,'modern',1,$2,true)", [a,'{"title":"Site A"}']);
  await query("select publish_haven_site($1,'minimal',1,$2,true)", [a,'{"title":"Site A"}']);
  assert.equal((await query('select * from site_revisions')).length, 2);
  assert.equal((await query('select * from audit_events')).length, 2);

  await db.exec(`set request.jwt.claim.sub = '${viewer}'`);
  await assert.rejects(query("select publish_haven_site($1,'modern',1,$2,true)",[a,'{"title":"Site A"}']), /Access denied/);
  assert.equal((await query("update sites set draft='{}' returning slug")).length,0);
  await db.exec('reset role; set role anon');
  await assert.rejects(query('select * from leads'),/permission denied/);
  await assert.rejects(query('select * from properties'),/permission denied/);
  const [{ data }] = await query("select haven_public_site('agence-a') as data");
  assert.equal(data.renderer,'minimal');
  assert.equal(data.slug,'agence-a');
  assert.deepEqual(data.properties.map(x => x.id),['ap']);
  assert.ok(!JSON.stringify(data).includes('secret'));
  assert.equal((await query("select haven_public_site('agence-b') as data"))[0].data,null);
  console.log('SQL OK — migration, isolation tenant, rôle lecteur, offres, transaction de publication, audit et projection publique.');
} finally {
  await db.close();
}
