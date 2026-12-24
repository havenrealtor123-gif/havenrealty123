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
  assert.deepEqual((await rows("select distinct t.kind from template_versions v join templates t on t.id=v.template_id where v.status='published'")), [{ kind: 'website' }]);
  assert.equal((await rows("select 1 from template_versions where status='published'")).length, 5);
  console.log('PASS: five published website models; micropages stay hidden until released.');

  // ---- Micropage --------------------------------------------------------
  const page = async (id = a) => (await rows('select haven_public_micropage($1) as page', [id]))[0].page;
  await as('authenticated', owner);
  await rows('select haven_save_micropage($1,$2)', [a, { name: 'Awa' }]);
  await assert.rejects(rows("select haven_publish_micropage($1,'micropage-carnet')", [a]), /Model unavailable/);
  await as('');
  await db.exec("update template_versions set status='published' where template_id like 'micropage-%'");
  await as('authenticated', owner);
  await assert.rejects(rows("select haven_publish_micropage($1,'modern')", [a]), /Model unavailable/);
  await assert.rejects(rows("select haven_set_site_type($1,'micropage')", [a]), /never published/);
  await assert.rejects(rows("update micropages set published='{}'"), /permission denied/);
  await assert.rejects(rows('select haven_save_micropage($1,$2)', [b, {}]), /Access denied/);
  await assert.rejects(rows("select haven_publish_micropage($1,'micropage-carnet')", [b]), /Access denied/);
  await assert.rejects(rows("select haven_set_site_type($1,'website')", [b]), /Access denied/);
  await as('anon');
  assert.equal(await page(), null); // never published
  await assert.rejects(rows('select * from micropages'), /permission denied/);
  await assert.rejects(rows('select haven_save_micropage($1,$2)', [a, {}]), /permission denied/);
  await as('authenticated', owner);
  await rows("select haven_publish_micropage($1,'micropage-carnet')", [a]);
  await rows('select haven_save_micropage($1,$2)', [a, { name: 'Brouillon' }]);
  await as('anon');
  assert.deepEqual(await page(), { renderer: 'carnet', content: { name: 'Awa' } });
  assert.equal(await page(b), null);
  const before = meta;
  assert.deepEqual((await rows('select haven_public_site_meta($1) as meta', [a]))[0].meta, before);
  await as('authenticated', owner);
  await rows("select haven_set_site_type($1,'website')", [a]);
  assert.equal(await page(), null);
  assert.equal((await rows('select draft from micropages'))[0].draft.name, 'Brouillon');
  await rows("select haven_set_site_type($1,'micropage')", [a]);
  assert.equal((await page()).content.name, 'Awa');
  await as('authenticated', other);
  assert.equal((await rows('select * from micropages')).length, 0);
  // Colours and font: online at once, without publishing the texts being drafted.
  const theme = { palette: 'ocean', font: 'lora' };
  await assert.rejects(rows('select haven_save_micropage_theme($1,$2)', [a, theme]), /Access denied/);
  await as('anon');
  await assert.rejects(rows('select haven_save_micropage_theme($1,$2)', [a, theme]), /permission denied/);
  await as('authenticated', owner);
  await assert.rejects(rows("select haven_save_micropage_theme($1,'[]')", [a]), /Invalid theme/);
  await rows('select haven_save_micropage_theme($1,$2)', [a, theme]);
  assert.deepEqual((await page()).content, { name: 'Awa', theme });
  assert.deepEqual((await rows('select draft from micropages'))[0].draft, { name: 'Brouillon', theme });
  console.log('PASS: micropage draft, publication, switch back and forth, isolation.');

  await as('');
  await db.exec(`update properties set location_mode='area', neighborhood='Kaloum', latitude=9.50912, longitude=-13.71221, area_latitude=9.5155, area_longitude=-13.7008, public_details='{"address":"1 rue A"}' where tenant_id='${a}' and id='pub'`);
  await as('anon');
  const album = (id, more) => ({ id, caption: id, photos: [], consent: true, hidden: false, ...more });
  const publishWith = async (handovers) => { await as(''); const [{ published }] = await rows('select published from micropages where tenant_id=$1', [a]); await rows('update micropages set published=$2 where tenant_id=$1', [a, { ...published, handovers }]); await as('anon'); const seen = (await page()).content; await as(''); await rows('update micropages set published=$2 where tenant_id=$1', [a, published]); await as('anon'); assert.equal(seen.name, published.name); return seen.handovers; };
  assert.deepEqual((await publishWith([album('un'), album('masque', { hidden: true }), album('sans-accord', { consent: false }), album('faux', { consent: 'true' }), 'x', null, album('deux')])).map((item) => item.id), ['un', 'deux']);
  assert.deepEqual(await publishWith([album('masque', { hidden: true })]), []); assert.equal(await publishWith('texte'), 'texte'); assert.equal(await publishWith(undefined), undefined);
  console.log('PASS: hidden albums and albums without agreement never leave the database.');
  const [area] = await rows('select * from haven_public_micropage_listings($1)', [a]);
  assert.equal(area.address, null);
  assert.equal(area.latitude, 9.516);
  const exposed = JSON.stringify([area, await rows('select * from haven_public_listings($1)', [a]), await rows("select haven_public_site('agence-a')")]);
  assert.ok(!/1 rue A|9\.50912|13\.71221/.test(exposed), exposed);
  assert.equal((await rows('select * from haven_public_micropage_listings($1)', [a])).length, 1);
  await as(''); await db.exec(`update properties set zip='99123', state='Conakry', features='{piscine}' where tenant_id='${a}' and id='pub'`);
  await assert.rejects(rows("update properties set features='{inconnu}' where id='pub'"), /check constraint/);
  await as('anon');
  const [found, ...rest] = await rows('select * from haven_public_search_listings($1)', [a]);
  assert.equal(rest.length, 0); assert.deepEqual([found.id, found.address, found.zip, found.state, found.features], ['pub', null, null, 'Conakry', ['piscine']]);
  assert.ok(!/1 rue A|9\.50912|13\.71221|99123/.test(JSON.stringify(found)));
  await as(''); await db.exec(`update properties set location_mode='exact', latitude=null, longitude=null where tenant_id='${a}' and id='pub'`); await as('anon');
  const near = (await rows('select * from haven_public_search_listings($1)', [a]))[0];
  assert.deepEqual([near.location_mode, near.address, near.zip, near.latitude, near.longitude], ['area', '1 rue A', '99123', 9.516, -13.701]);
  await as(''); await db.exec(`update properties set location_mode='area', latitude=9.50912, longitude=-13.71221 where tenant_id='${a}' and id='pub'`); await as('anon');
  console.log('PASS: "secteur" mode never exposes the address or exact position, on any site type.');

  const send = (who, email, extra = {}) => rows("select haven_public_request($1,$2,'Koffi',$3,'Bonjour','+225','pub','Visite',$4) as r", [a, who, email, extra]);
  await assert.rejects(send('v1', 'k@example.com'), /permission denied/);
  await as('service_role');
  for (let i = 0; i < 5; i++) assert.equal((await send('v1', 'K@example.com', { visitDate: '2027-01-0' + (i + 1) }))[0].r, 'ok');
  assert.equal((await send('v1', 'k@example.com'))[0].r, 'limited');
  assert.equal((await send('v2', 'awa@example.com', { reason: 'Louer' }))[0].r, 'ok');
  await as('');
  const [koffi] = await rows("select source, details from leads where email='k@example.com'");
  assert.equal(koffi.source, 'Vitrine');
  assert.equal(koffi.details.history.length, 5);
  assert.ok(koffi.details.created_at);
  const requests = await rows("select i.kind, i.property_id, i.details from inquiries i join leads l on l.id=i.lead_id where l.email='k@example.com' order by i.details->>'visitDate'");
  assert.deepEqual(requests.map((r) => r.details.visitDate), ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05']);
  assert.ok(requests.every((r) => r.kind === 'Visite' && r.property_id === 'pub'));
  const [awa] = await rows("select details from leads where email='awa@example.com'");
  assert.equal(awa.details.history[0].text, 'Demande du site · Louer');
  assert.equal(awa.details.created_at, undefined);
  console.log('PASS: requests — one lead, full history, slot kept, 5 per hour per visitor, server only.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally { await db.close(); }
