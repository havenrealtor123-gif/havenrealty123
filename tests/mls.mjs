// HAVEN MLS Connect: connector, encryption, database rights and sync engine.
// Real Postgres (PGlite) with every migration, the real Spark adapter, and the
// demonstration server in place of Flexmls. NO CALL IS MADE TO THE REAL API.
//   node tests/mls.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createClient } from '@supabase/supabase-js';
import { SECRET_KEY, startFakeSupabase } from './fake-supabase.mjs';

// The application's TypeScript files, run by Node as they are.
registerHooks({ resolve(name, context, next) { try { return next(name, context); } catch (error) { if (name.startsWith('.')) return next(`${name}.ts`, context); throw error; } } });
process.env.MLS_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
const { encrypt, decrypt } = await import('../src/lib/mls/crypto.ts');
const { buildFilter, quote, readListing, sparkAdapter } = await import('../src/lib/mls/spark.ts');
const { resoFilter, resoAdapter } = await import('../src/lib/mls/reso.ts');
const { compile, demoFetch, demoListings, DEMO_MAPPING } = await import('../src/lib/mls/demo.ts');
const { authorizeUrl, checkIdToken } = await import('../src/lib/mls/oidc.ts');
const { propertyId } = await import('../src/lib/mls/convert.ts');
const { callMls, loadConfig, readSecret, saveSecret, saveTokens } = await import('../src/lib/mls/server.ts');
const { enqueue, runQueue } = await import('../src/lib/mls/sync.ts');
const { features } = await import('../src/lib/mls/flags.ts');
const { readCriteria } = await import('../src/core/listing-search.ts');

let failed = 0;
const step = async (name, work) => { try { await work(); console.log(`PASS: ${name}`); } catch (e) { failed++; console.log(`FAIL: ${name}\n   ${String(e.stack).split('\n').slice(0, 9).join('\n   ')}`); } };
const base = { id: 'c1', provider_id: 'flexmls', name: 'Démo', mode: 'demo', adapter: 'spark', auth_method: 'oidc', api_role: 'private', client_id: 'x', site_origin: 'https://haven.test', replication: false, capabilities: {}, demo: {}, mapping: DEMO_MAPPING, tenants: [], suspended: false, currency: 'USD', saved_minutes: 30, license_until: null };
const query = (over = {}) => ({ ...readCriteria({}), ...over });
const answer = (body, status = 200, headers = {}) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
const always = { allow: async () => true };

// ------------------------------------------------------------------ Connector
await step('encryption: tampered, moved or foreign values do not open; key rotation works', () => {
  const box = encrypt('secret', 'config:1:a');
  assert.ok(!box.includes('secret')); assert.equal(decrypt(box, 'config:1:a'), 'secret');
  assert.throws(() => decrypt(box, 'config:2:a')); assert.throws(() => decrypt(box.slice(0, -2) + 'AA', 'config:1:a'));
  const old = process.env.MLS_ENCRYPTION_KEY;
  process.env.MLS_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64'); assert.throws(() => decrypt(box, 'config:1:a'));
  process.env.MLS_ENCRYPTION_KEY_PREVIOUS = old; assert.equal(decrypt(box, 'config:1:a'), 'secret');
  delete process.env.MLS_ENCRYPTION_KEY_PREVIOUS; process.env.MLS_ENCRYPTION_KEY = old;
});
await step('SparkQL: visitor text stays inside its quotes', () => {
  assert.equal(quote("O'Fallon' Or ListPrice Gt 0"), "'O\\'Fallon\\' Or ListPrice Gt 0'");
  const filter = buildFilter(query({ place: "x' Or City Ne 'y", min: 100000, beds: 3, transaction: 'Vente', type: 'Condo', features: ['piscine'] }), { ...base, capabilities: { fields: { PoolYN: 'Boolean' } } }, { exclude: ['A1'] });
  assert.match(filter, /ListPrice Ge 100000\.00/); assert.match(filter, /PoolYN Eq true/); assert.match(filter, /PropertyType Ne 'R'/); assert.match(filter, /ListingId Ne 'A1'/);
  assert.equal(compile(filter)({ City: 'z', MlsStatus: 'Active', ListPrice: 200000, BedsTotal: 4, PoolYN: true, PropertySubType: 'Condominium', PropertyType: 'A' }), false);
  assert.match(resoFilter(query({ place: "O'Fallon" }), base), /City eq 'O''Fallon'/);
});
await step('requests: documented address, headers and paging; error codes understood', async () => {
  const calls = [];
  const client = { ...always, fetch: async (url, init) => { calls.push([new URL(url), init]); return answer({ D: { Success: true, Results: [], Pagination: { TotalRows: 0 } } }); } };
  await sparkAdapter(client, base).search('tok', query(), { skip: 50, limit: 100 });
  const [url, init] = calls[0];
  assert.equal(url.origin + url.pathname, 'https://sparkapi.com/v1/listings'); assert.equal(url.searchParams.get('_limit'), '25'); assert.equal(url.searchParams.get('_skip'), '50');
  assert.equal(init.headers.Authorization, 'Bearer tok'); assert.equal(init.redirect, 'error'); assert.ok(!String(url).includes('tok'));
  await sparkAdapter(client, { ...base, replication: true }).mine('tok', 'a', { from: '2026-01-01T00:00:00Z', to: '2026-01-02T00:00:00Z', page: 1 });
  assert.equal(calls[1][0].host, 'replication.sparkapi.com'); assert.match(calls[1][0].searchParams.get('_filter'), /ModificationTimestamp Bt 2026-01-01T00:00:00Z,2026-01-02T00:00:00Z/);
  const kind = async (body, status, headers) => { try { await sparkAdapter({ ...always, fetch: async () => answer(body, status, headers) }, base).account('t'); } catch (e) { return e.kind; } };
  const bad = (Code) => ({ D: { Success: false, Code, Message: 'x' } });
  assert.deepEqual([await kind(bad(1020), 401), await kind(bad(1000), 401), await kind(bad(1550), 429), await kind(bad(1500), 403), await kind(bad(1515), 503), await kind('<html>', 200)], ['expired', 'auth', 'quota', 'permission', 'unavailable', 'invalid']);
  await assert.rejects(sparkAdapter({ allow: async () => false, fetch }, base).account('t'), { kind: 'quota' });
});
await step('listing: private remarks, private photos and masked fields never get through', () => {
  const row = demoListings(base, 'demo-abcd').find((r) => r.StandardFields.StreetNumber === '********');
  row.StandardFields.Photos.push({ Privacy: 'Private', Uri1280: 'https://x.test/private.jpg' }, { Privacy: 'Public', Uri1280: 'javascript:alert(1)' });
  const l = readListing(row, base), text = JSON.stringify(l);
  assert.equal(l.address, null); assert.equal(l.latitude, null); assert.equal(l.photos.length, 4);
  assert.ok(!/CONFIDENTIEL|private\.jpg|javascript|\*\*\*/.test(text));
});
await step('filters the MLS does not announce are refused, not ignored', async () => {
  await assert.rejects(sparkAdapter({ ...always, fetch }, { ...base, mapping: {} }).search('t', query({ features: ['piscine'] }), { skip: 0, limit: 5 }), { kind: 'unsupported' });
  await assert.rejects(resoAdapter({ ...always, fetch }, base).search('t', query({ features: ['jardin'] }), { skip: 0, limit: 5 }), { kind: 'unsupported' });
});
await step('drawn zone: documented polygon, same answer as on the map, too wide refused', async () => {
  const zone = [[40.2, -83.2], [40.2, -82.8], [39.9, -82.8], [39.9, -83.2]], filter = buildFilter(query({ zone }), base);
  assert.match(filter, / And Location Eq polygon\('40\.20000 -83\.20000,40\.20000 -82\.80000,39\.90000 -82\.80000,39\.90000 -83\.20000'\)/);
  const found = demoListings(base, 'demo-abcd').filter((row) => compile(filter)(row.StandardFields));
  assert.ok(found.length > 5); assert.ok(found.every(({ StandardFields: f }) => f.Latitude > 39.9 && f.Latitude < 40.2 && f.Longitude > -83.2 && f.Longitude < -82.8));
  await assert.rejects(sparkAdapter({ ...always, fetch }, base).search('t', query({ zone: [[10, -100], [40, 0], [0, 0]] }), { skip: 0, limit: 5 }), { kind: 'unsupported' });
  await assert.rejects(resoAdapter({ ...always, fetch }, base).search('t', query({ zone }), { skip: 0, limit: 5 }), { kind: 'unsupported' });
});
await step('RESO rows become the same kind of listing', async () => {
  const value = [{ ListingKey: 'K', ListingId: '9', MlsStatus: 'Active', PropertyType: 'A', PropertySubType: 'Condominium', ListPrice: 5, City: 'Dublin', UnparsedAddress: '1 Main St, Dublin', LivingArea: 1000, BedroomsTotal: 2, ModificationTimestamp: '2026-12-01T00:00:00Z', PrivateRemarks: 'secret', Media: [{ MediaURL: 'https://x.test/a.jpg' }] }];
  const page = await resoAdapter({ ...always, fetch: async () => answer({ value, '@odata.count': 1 }) }, base).search('t', query(), { skip: 0, limit: 5 });
  assert.deepEqual([page.total, page.items[0].address, page.items[0].type, page.items[0].bedrooms, page.items[0].photos.length], [1, '1 Main St', 'Condo', 2, 1]); assert.ok(!JSON.stringify(page).includes('secret'));
});
await step('sign-in address carries state and nonce, never a secret; foreign id_token refused', () => {
  const url = new URL(authorizeUrl({ ...base, mode: 'live' }, 'S', 'N'));
  assert.equal(url.origin + url.pathname, 'https://sparkplatform.com/openid/authorize');
  assert.deepEqual(Object.fromEntries(url.searchParams), { client_id: 'x', scope: 'openid', response_type: 'code', redirect_uri: 'https://haven.test/api/mls/callback', state: 'S', nonce: 'N' });
  const jwt = (claims) => `a.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.c`;
  checkIdToken(jwt({ nonce: 'N', aud: 'x' }), 'N', 'x'); assert.throws(() => checkIdToken(jwt({ nonce: 'Z' }), 'N', 'x')); assert.throws(() => checkIdToken(jwt({ aud: 'other' }), 'N', 'x'));
});

// ------------------------------------------------------------------- Database
const PORT = 39884, api = await startFakeSupabase(PORT);
const db = createClient(`http://127.0.0.1:${PORT}`, SECRET_KEY, { auth: { persistSession: false } });
const sql = async (text, params) => (await api.db.query(text, params)).rows;
const [A, B] = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
const [UA, UB] = ['33333333-3333-4333-8333-333333333333', '44444444-4444-4444-8444-444444444444'];
await api.addUser(UA, 'a@example.com', 'Motdepasse1!'); await api.addUser(UB, 'b@example.com', 'Motdepasse1!');
await sql("insert into tenants(id,name,company) values ($1,'A','A'),($2,'B','B')", [A, B]);
await sql("insert into sites(tenant_id,slug) values ($1,'aaa'),($2,'bbb') on conflict do nothing", [A, B]);
await sql("insert into tenant_members values ($1,$2,'owner'),($3,$4,'owner')", [A, UA, B, UB]);
await sql("insert into properties(tenant_id,id,address,city,type,transaction,status,price,published) values ($1,'manuel','1 rue','Columbus','Maison','Vente','Actif',100,true)", [A]);
const as = (user, text, params) => api.db.transaction(async (tx) => { await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [user]); await tx.exec('set local role authenticated'); return (await tx.query(text, params)).rows; });
const count = async (where = 'true') => (await sql(`select count(*)::int n from properties where ${where}`))[0].n;

await step('everything is off after the migration', async () => {
  assert.ok(Object.values(await features(db, A)).every((on) => !on));
  assert.equal((await sql('select haven_mls_publishable(null) v'))[0].v, false);
});
await step('public rights need an IDX key and a licence reference; live needs a successful test', async () => {
  const insert = (columns, values) => sql(`insert into mls_configs(name,${columns}) values ('x',${values})`);
  await assert.rejects(insert('allow_publication,license_reference', "true,'L1'"), /mls_public_needs_idx/);
  await assert.rejects(insert('api_role,allow_idx_search', "'idx',true"), /mls_rights_need_proof/);
  await assert.rejects(insert('mode', "'live'"), /mls_live_is_tested/); await assert.rejects(insert('mode', "'demo'"), /mls_demo_is_isolated/);
});

await sql("update feature_flags set mode='selected', tenants=$1::uuid[] where key in ('mls_connect','mls_sync')", [[A, B]]);
const [{ id: CFG }] = await sql("insert into mls_configs(name,mode,tenants,mapping) values ('Démo','demo',$1::uuid[],$2) returning id", [[A, B], JSON.stringify(DEMO_MAPPING)]);
const connect = async (tenant, user, agent) => {
  const [row] = await sql('insert into mls_connections(config_id,tenant_id,user_id,account_id) values ($1,$2,$3,$4) returning id', [CFG, tenant, user, `demo-${agent}`]);
  await saveTokens(db, row.id, { access: `demo-access.${agent}`, refresh: `demo-refresh.${agent}`, expiresAt: new Date(Date.now() + 864e5).toISOString() });
  return row.id;
};
const demo = (state) => sql('update mls_configs set demo=$1 where id=$2', [JSON.stringify(state), CFG]);
const sync = async (connection, kind) => { await enqueue(db, connection, kind); return runQueue(db, { connection }); };
const connection = async (id) => (await sql('select * from mls_connections where id=$1', [id]))[0];
let ca, cb;
const { idxLink, searchPublic, siteSearch, marketNotice, noticesFor } = await import('../src/lib/mls/market.ts');
const { runMlsTool, mlsForAi } = await import('../src/lib/mls/ai.ts');
const { currencyCode, localeFrom } = await import('../src/lib/ui/format.ts');
const { cleanCurrency } = await import('../src/lib/ui/currency.ts');
process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${PORT}`; process.env.SUPABASE_SECRET_KEY = SECRET_KEY;

await step('currency: symbols and words understood, unknown refused, surfaces not relabelled', () => {
  assert.deepEqual(['$', 'usd', '€', 'euros', 'FCFA', 'FG', '£', '', 'abc', 'dirhams ?'].map((v) => currencyCode(v)), ['USD', 'USD', 'EUR', 'EUR', 'XOF', 'GNF', 'GBP', null, null, null]);
  assert.equal(currencyCode('$', 'Canada'), 'CAD');
  assert.deepEqual([localeFrom('$', ''), localeFrom('USD', ''), localeFrom('', ''), localeFrom('USD', 'Guinée')].map((l) => `${l.currency} ${l.unit}`), ['USD m²', 'USD ft²', 'EUR m²', 'USD m²']);
  assert.ok(cleanCurrency('abc', '').error); assert.ok(cleanCurrency('$', '').error); assert.deepEqual(cleanCurrency('$', 'États-Unis'), { code: 'USD' }); assert.deepEqual(cleanCurrency('', ''), { code: '' });
});
await step('exclusions, place and status codes: one list, only searchable fields', () => {
  const many = Array.from({ length: 40 }, (_, i) => `N${i}`), filter = buildFilter(query({ place: 'Dublin' }), { ...base, mapping: { ...base.mapping, statuses: { Actif: ['A', 'CS'] } } }, { exclude: many });
  assert.equal(filter.match(/ListingId Ne/g).length, 1); assert.ok(filter.includes("'N39'")); assert.ok(!filter.includes('SubdivisionName')); assert.match(filter, /'CS'/);
  assert.match(buildFilter(query({ place: 'Dublin' }), { ...base, capabilities: { fields: { SubdivisionName: 'Character' } } }), /SubdivisionName/);
  const test = compile("ListingId Ne 'a','b'"); assert.deepEqual([test({ ListingId: 'a' }), test({ ListingId: 'b' }), test({ ListingId: 'c' })], [false, false, true]);
});
await step('a field the MLS cannot search is refused; the assistant is told why', async () => {
  await assert.rejects(sparkAdapter({ ...always, fetch }, { ...base, capabilities: { closed: ['YearBuilt'] } }).search('t', query({ yearMin: 2000 }), { skip: 0, limit: 5 }), { kind: 'unsupported' });
});
await step('display rules: required fields, listing logo before the MLS logo, nothing private', async () => {
  const system = { Mls: 'M', MlsId: 'm', DisplayCompliance: { m: { DisclaimerTextOnly: 'Regle', View: { Summary: { DisplayCompliance: ['ListOfficeName'] }, Detail: { DisplayCompliance: ['ListOfficeName', 'CoListOfficeName', 'PrivateRemarks'] } } } }, Configuration: [{ IdxDisclaimerTextOnly: 'Avis', IdxLogoSmall: { LogoUri: 'http://cdn.test/l.png', Type: 'Uri' } }] };
  const fake = async (url) => answer({ D: { Success: true, Results: [String(url).includes('/system') ? system : { YearBuilt: { Searchable: false } }] } });
  const capabilities = await sparkAdapter({ ...always, fetch: fake }, base).capabilities('t');
  assert.deepEqual([capabilities.disclaimer, capabilities.logo, capabilities.summary, capabilities.closed], ['Avis Regle', 'https://cdn.test/l.png', ['ListOfficeName'], ['YearBuilt']]);
  const config = { ...base, capabilities }, [raw] = demoListings(base, 'demo-abcd');
  raw.StandardFields.CoListOfficeName = 'Autre agence'; raw.DisplayCompliance = { IDXLogoSmall: { LogoUri: 'Texte logo', Type: 'Text' }, View: 'Detail' };
  const notice = marketNotice(readListing(raw, config), config);
  assert.equal(notice.required.CoListOfficeName, 'Autre agence'); assert.equal(notice.required.PrivateRemarks, undefined); assert.deepEqual([notice.logo, notice.full], [{ url: '', text: 'Texte logo' }, true]);
  assert.ok(Date.parse(notice.read) > Date.now() - 60_000);
  delete raw.DisplayCompliance; assert.equal(marketNotice(readListing(raw, config), config).logo.url, 'https://cdn.test/l.png');
});

await step('first sync imports the 14 listings of the agent only, once', async () => {
  ca = await connect(A, UA, 'aaaa'); cb = await connect(B, UB, 'bbbb');
  assert.deepEqual(await sync(ca, 'reconcile'), { jobs: 1, failed: 0 });
  assert.equal(await count("source='demo'"), 14); assert.equal(await count(`source='demo' and tenant_id='${A}'`), 14);
  await sync(ca, 'reconcile'); await sync(ca, 'own'); assert.equal(await count("source='demo'"), 14);
  assert.equal(await count('published and source <> \'manual\''), 0, 'nothing is published by itself');
  assert.equal((await sql("select price from properties where id='manuel'"))[0].price, '100');
});
await step('no confidential text or token anywhere in the database', async () => {
  for (const table of ['properties', 'mls_connections', 'mls_logs', 'mls_secrets', 'mls_sync_jobs']) assert.ok(!/CONFIDENTIEL|demo-access|demo-refresh/.test(JSON.stringify(await sql(`select * from ${table}`))), table);
});
await step('incremental: new price, new listing; then withdrawal at the next full pass', async () => {
  const at = new Date(Date.now() - 5000).toISOString();
  await demo({ price: 1, fresh: 1, at });
  await sync(ca, 'own');
  assert.equal(await count("source='demo'"), 15); assert.equal(await count("history::text like '%Prix modifié%'"), 2);
  await demo({ price: 1, fresh: 1, removed: 3, at });
  await sync(ca, 'own'); assert.equal(await count("source='demo'"), 15);
  await sync(ca, 'reconcile'); assert.equal(await count("source='demo'"), 12); assert.equal(await count("id='manuel'"), 1);
  await demo({});
});
await step('pages: 60 listings, several with the same date, all read', async () => {
  await demo({ fresh: 46, at: '2026-12-20T10:00:00.000Z' });
  await sync(ca, 'reconcile'); assert.equal(await count(`source='demo' and tenant_id='${A}'`), 60);
  await demo({}); await sync(ca, 'reconcile'); assert.equal(await count("source='demo'"), 14);
});
await step('a stopped pass goes on where it was; an abandoned job is taken over', async () => {
  await demo({ fresh: 46, at: '2026-12-20T10:00:00.000Z' });
  await enqueue(db, ca, 'reconcile');
  const [job] = (await db.rpc('mls_claim_job', { only_connection: ca })).data;
  assert.equal((await db.rpc('mls_claim_job', { only_connection: ca })).data.length, 0, 'one worker at a time');
  await sql("update mls_sync_jobs set locked_until=now()-interval '1 second' where id=$1", [job.id]);
  assert.deepEqual(await runQueue(db, { connection: ca }), { jobs: 1, failed: 0 });
  assert.equal(await count("source='demo'"), 60); await demo({}); await sync(ca, 'reconcile');
});
await step('outage and quota: listings kept, retry later, then recovery', async () => {
  for (const failure of ['down', 'quota', 'invalid']) {
    await demo({ failure }); assert.deepEqual(await sync(ca, 'own'), { jobs: 0, failed: 1 });
    const [job] = await sql("select * from mls_sync_jobs where connection_id=$1 and status='queued'", [ca]);
    assert.ok(job.run_after > new Date(Date.now() + 50_000)); assert.ok((await connection(ca)).last_error); assert.equal(await count("source='demo'"), 14);
    await demo({}); await sql('update mls_sync_jobs set run_after=now() where id=$1', [job.id]); await runQueue(db, { connection: ca });
    assert.equal((await connection(ca)).last_error, '');
  }
});
await step('token: renewed before it runs out; refused renewal asks to reconnect', async () => {
  await sql("update mls_connections set token_expires_at=now()-interval '1 hour' where id=$1", [ca]);
  await sync(ca, 'own'); assert.ok((await connection(ca)).token_expires_at > new Date()); assert.equal((await connection(ca)).status, 'active');
  await demo({ failure: 'expired' }); await sync(ca, 'own');
  assert.equal((await connection(ca)).status, 'expired'); assert.equal((await sql("select status from mls_sync_jobs where connection_id=$1 order by id desc limit 1", [ca]))[0].status, 'failed');
  await demo({}); await sql("update mls_connections set status='active' where id=$1", [ca]);
});
await step('HAVEN allowance per configuration stops the calls', async () => {
  await sql('update mls_configs set quota=10 where id=$1', [CFG]); await sql('delete from mls_api_usage');
  let kind = ''; const config = await loadConfig(db, CFG), link = await connection(ca);
  for (let i = 0; i < 12; i++) try { await callMls(db, config, link, (a, t) => a.account(t)); } catch (e) { kind = e.kind; }
  assert.equal(kind, 'quota'); await sql('update mls_configs set quota=1500 where id=$1', [CFG]);
});

// ---------------------------------------------------------- Rights, isolation
await step('agents never see each other: connections, listings, tokens, configurations', async () => {
  await sync(cb, 'reconcile');
  assert.equal((await as(UA, 'select * from mls_connections')).length, 1);
  assert.equal((await as(UB, `select * from properties where tenant_id='${A}'`)).length, 0);
  for (const table of ['mls_configs', 'mls_secrets', 'mls_logs', 'mls_sync_jobs', 'mls_oauth_states', 'feature_flags']) await assert.rejects(as(UA, `select * from ${table}`), /permission denied/, table);
  for (const call of [`mls_disconnect('${cb}')`, `mls_apply_listings('${cb}','[]')`, 'mls_claim_job()', 'mls_purge()']) await assert.rejects(as(UA, `select ${call}`), /permission denied/, call);
  await assert.rejects(as(UA, `update mls_connections set tenant_id='${B}'`), /permission denied/);
});
const one = async () => (await sql(`select id from properties where tenant_id='${A}' and source='demo' and status='Actif' order by id limit 1`))[0].id;
await step('an agent cannot rewrite, delete, fake or (without rights) publish an MLS listing', async () => {
  const id = await one();
  await assert.rejects(as(UA, 'update properties set price=1 where id=$1', [id]), /MLS_READ_ONLY/); await assert.rejects(as(UA, 'delete from properties where id=$1', [id]), /MLS_READ_ONLY/);
  await assert.rejects(as(UA, "update properties set source='manual', mls_connection_id=null where id=$1", [id]), /MLS_READ_ONLY/);
  await assert.rejects(as(UA, 'update properties set published=true where id=$1', [id]), /MLS_NOT_PUBLISHABLE/);
  await as(UA, "update properties set price=101 where id='manuel'"); await as(UA, "update properties set price=100 where id='manuel'");
});
const money = (currency, country) => sql('insert into agent_profiles(user_id,currency,country) values ($1,$2,$3) on conflict (user_id) do update set currency=$2, country=$3', [UA, currency, country]);
await step('visitors: 60 requests each, agents always keep a share, no fault put on the agent', async () => {
  await sql('delete from mls_api_usage'); await sql("update mls_connections set last_error=''"); const config = await loadConfig(db, CFG), link = await connection(ca);
  const ask = async (visitor) => { try { await callMls(db, config, link, (a, t) => a.account(t), visitor); return 'ok'; } catch (e) { return e.kind; } };
  const answers = []; for (let i = 0; i < 62; i++) answers.push(await ask('v1'));
  assert.deepEqual([answers.indexOf('busy'), await ask('v2'), await ask('')], [60, 'ok', 'ok']); assert.equal((await connection(ca)).last_error, '');
  await sql('update mls_configs set quota=100 where id=$1', [CFG]); let shared = 'ok'; for (let i = 0; i < 20 && shared === 'ok'; i++) shared = await ask('v3');
  assert.deepEqual([shared, await ask('')], ['busy', 'ok']); assert.ok((await sql('select calls from mls_api_usage'))[0].calls < 80);
  await assert.rejects(as(UA, `select mls_take_public_quota('${CFG}','x')`), /permission denied/); await assert.rejects(as(UA, 'select * from mls_visitor_usage'), /permission denied/);
  await sql('update mls_configs set quota=1500 where id=$1', [CFG]); await sql('delete from mls_api_usage'); await sql('delete from mls_visitor_usage');
});
await step('currency of a connected MLS cannot change; the rest of the profile can', async () => {
  await money('USD', 'États-Unis');
  await assert.rejects(money('EUR', 'France'), /MLS_CURRENCY/); await assert.rejects(money('', ''), /MLS_CURRENCY/);
  await sql("insert into agent_profiles(user_id,city) values ($1,'Dublin') on conflict (user_id) do update set city='Dublin'", [UA]);
  assert.deepEqual(await sql('select city, currency from agent_profiles where user_id=$1', [UA]), [{ city: 'Dublin', currency: 'USD' }]);
});
await step('modes: local, hybrid, MLS alone; wrong currency or licence over closes the MLS', async () => {
  await assert.rejects(sql('update mls_configs set allow_indexing=true where id=$1', [CFG]), /mls_indexing_needs_rights/);
  await sql("update mls_configs set api_role='idx', allow_idx_search=true, license_reference='TEST' where id=$1", [CFG]);
  await sql("update feature_flags set mode='on' where key in ('property_search','idx_connect')");
  const mode = (value) => sql('insert into mls_site_settings(tenant_id,site_mode) values ($1,$2) on conflict (tenant_id) do update set site_mode=$2', [A, value]);
  const own = [{ id: 'manuel', address: '1 rue', city: 'Columbus', state: '', zip: '', neighborhood: '', type: 'Maison', transaction: 'Vente', status: 'Actif', price: '100', features: [], surface: null, bedrooms: null, baths: null }];
  const look = async () => { const site = await siteSearch(db, A, 'v9'); return { site, ...(await searchPublic(db, site.idx, own, query(), { locale: localeFrom('USD', 'États-Unis'), lang: 'fr', page: 1, size: 12, only: site.only })) }; };
  await mode('standard'); const local = await look(); assert.deepEqual([local.site.idx, local.total, local.ownTotal], [null, 1, 1]);
  await mode('idx'); const hybrid = await look(); assert.equal(hybrid.site.only, false); assert.equal(hybrid.ownTotal, 1); assert.ok(hybrid.total > 200);
  await mode('idx_only'); const alone = await look(); assert.equal(alone.site.only, true); assert.equal(alone.ownTotal, 0); assert.ok(alone.total >= hybrid.total - 1); assert.equal(alone.market.length, 12);
  await demo({ failure: 'down' }); await sql('delete from mls_visitor_usage');
  const down = await searchPublic(db, (await siteSearch(db, A, 'v9')).idx, own, query({ min: 7 }), { locale: localeFrom('USD', 'États-Unis'), lang: 'fr', page: 1, size: 12, only: true }); assert.deepEqual([down.problem, down.total], ['unavailable', 0]); await demo({});
  await sql('update mls_configs set license_until=current_date-1 where id=$1', [CFG]); const over = await look(); assert.deepEqual([over.site.only, over.total], [false, 1]); await sql('update mls_configs set license_until=null where id=$1', [CFG]);
  await sql("update mls_configs set currency='CAD' where id=$1", [CFG]); assert.equal(await idxLink(db, A), null); await sql("update mls_configs set currency='USD' where id=$1", [CFG]); assert.ok(await idxLink(db, A));
});
await step('assistant: nothing of the MLS without written permission, real results with it', async () => {
  assert.deepEqual(await mlsForAi(A, UA), { hidden: true, link: null }); assert.ok((await runMlsTool({}, { hidden: true, link: null })).erreur);
  await sql("update feature_flags set mode='on' where key='mls_ai'"); assert.equal((await mlsForAi(A, UA)).hidden, true);
  await sql("update mls_configs set allow_ai=true, license_reference='TEST' where id=$1", [CFG]);
  const open = await mlsForAi(A, UA), found = await runMlsTool({ lieu: 'Miami', prix_max: 900000, chambres: 3 }, open);
  assert.equal(open.hidden, false); assert.ok(found.total > 0); for (const l of found.annonces) { assert.equal(l.ville, 'Miami'); assert.ok(l.prix <= 900000 && l.chambres >= 3); assert.equal(l.devise, 'USD'); assert.ok(l.numero_mls && l.agence); }
  assert.ok(!/CONFIDENTIEL|demo-access/.test(JSON.stringify(found))); assert.equal((await mlsForAi(A, UB)).link, null, 'another user gets no access');
  await sql('update mls_configs set allow_ai=false where id=$1', [CFG]); assert.equal((await mlsForAi(A, UA)).hidden, true);
});
const online = async (fn = 'haven_public_listings') => (await sql(`select id from ${fn}($1)`, [A])).map((r) => r.id);
await step('published with the rights; hidden at once when they end', async () => {
  const id = await one(), all = ['haven_public_listings', 'haven_public_micropage_listings', 'haven_public_search_listings'];
  await sql("update mls_configs set api_role='idx', allow_publication=true, license_reference='TEST' where id=$1", [CFG]);
  await as(UA, 'update properties set published=true where id=$1', [id]);
  for (const fn of all) assert.ok((await online(fn)).includes(id), fn);
  const site = (await sql("select haven_public_site('aaa') v"))[0].v; assert.ok(!JSON.stringify(site).includes(id));
  for (const [off, on] of [["suspended=true", "suspended=false"], ["license_until=current_date-1", 'license_until=null'], ["tenants=array['22222222-2222-4222-8222-222222222222']::uuid[]", `tenants=array['${A}','${B}']::uuid[]`]]) {
    await sql(`update mls_configs set ${off} where id=$1`, [CFG]);
    for (const fn of all) assert.deepEqual(await online(fn), ['manuel'], `${off} ${fn}`);
    await sql(`update mls_configs set ${on} where id=$1`, [CFG]);
  }
  await sql("update properties set mls_expires_at=now()-interval '1 minute' where id=$1", [id]); assert.deepEqual(await online(), ['manuel']);
  await assert.rejects(sql("select haven_public_contact($1,'V','v@example.com','Bonjour','',$2,'Visite')", [A, (await sql(`select id from properties where tenant_id='${A}' and not published limit 1`))[0].id]).then(async () => { const [row] = await sql("select property_id from inquiries order by created_at desc limit 1"); if (!row.property_id) throw new Error('ignored'); }), /./);
});
await step('data past 24 hours is emptied, the publication choice survives the next sync', async () => {
  const id = await one(); await sql('select mls_purge()');
  const [row] = await sql('select * from properties where id=$1', [id]);
  assert.deepEqual([row.mls_data, row.description, row.price, row.published], [{}, '', '0', true]);
  await sync(ca, 'reconcile'); assert.ok((await online()).includes(id)); assert.ok((await sql('select price from properties where id=$1', [id]))[0].price > 0);
});
await step('secrets: unreadable in the database, tied to their owner', async () => {
  await saveSecret(db, { config_id: CFG }, 'client_secret', 'top-secret'); await saveSecret(db, { config_id: CFG }, 'client_secret', 'top-secret-2');
  assert.equal(await readSecret(db, { config_id: CFG }, 'client_secret'), 'top-secret-2'); assert.ok(!JSON.stringify(await sql('select * from mls_secrets')).includes('top-secret'));
});
await step('disconnection removes listings, tokens and jobs, and nothing else', async () => {
  await db.rpc('mls_disconnect', { connection: ca });
  assert.equal(await count(`tenant_id='${A}'`), 1); assert.equal(await count(`tenant_id='${B}' and source='demo'`), 14);
  assert.equal((await sql('select * from mls_secrets where connection_id=$1', [ca])).length, 0);
});
await step('scale: 10,000 agents, the queue stays fast', async () => {
  await api.db.exec(`insert into auth.users(id,email) select ('00000000-0000-4000-9000-'||lpad(i::text,12,'0'))::uuid, 'agent'||i||'@scale.test' from generate_series(1,10000) i`);
  await sql(`insert into mls_connections(config_id,tenant_id,user_id) select $1,$2,('00000000-0000-4000-9000-'||lpad(i::text,12,'0'))::uuid from generate_series(1,10000) i`, [CFG, B]);
  let t = Date.now(); const [{ n }] = await sql('select mls_enqueue_due() n'); const queued = Date.now() - t; assert.ok(n >= 10000);
  t = Date.now(); for (let i = 0; i < 20; i++) assert.equal((await sql('select id from mls_claim_job()')).length, 1); const claim = (Date.now() - t) / 20;
  console.log(`   ${n} jobs queued in ${queued} ms, ${claim.toFixed(1)} ms per claim`); assert.ok(queued < 20000 && claim < 500);
});
assert.equal(propertyId(base, { mlsId: 'm', key: 'k' }), propertyId(base, { mlsId: 'm', key: 'k' }));
console.log('NOT RUN: real Flexmls sign-in and Spark/RESO calls (no official credentials yet).');
console.log(failed ? `${failed} step(s) failed` : 'MLS OK');
process.exit(failed ? 1 : 0);
