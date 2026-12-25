// HAVEN MLS Connect from end to end in a real browser: administrator, agent, visitor.
// Local fake Supabase, demonstration MLS. Never production, never the real Flexmls.
//   node tests/mls-ui.mjs          screenshots in test-results/mls-ui
//   node tests/mls-ui.mjs serve    keep it open: http://127.0.0.1:39878 (admin@example.com or claire@example.com / Motdepasse1!)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';
import { PUBLIC_KEY, SECRET_KEY, startFakeSupabase } from './fake-supabase.mjs';

const API = 'http://127.0.0.1:39886', BASE = 'http://127.0.0.1:39878', out = 'test-results/mls-ui', PASS = 'Motdepasse1!';
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const [A, B] = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
const [UA, UB, UX] = ['33333333-3333-4333-8333-333333333333', '44444444-4444-4444-8444-444444444444', '66666666-6666-4666-8666-666666666666'];
const api = await startFakeSupabase(39886);
const sql = async (text, params) => (await api.db.query(text, params)).rows;
for (const [id, email] of [[UA, 'claire@example.com'], [UB, 'hugo@example.com'], [UX, 'admin@example.com']]) await api.addUser(id, email, PASS);
await sql("insert into tenants(id,name,company) values ($1,'Claire Martin','Agence Claire'),($2,'Hugo Petit','Agence Hugo')", [A, B]);
await sql("insert into sites(tenant_id,slug) values ($1,'claire'),($2,'hugo') on conflict do nothing", [A, B]);
await sql("insert into tenant_members values ($1,$2,'owner'),($3,$4,'owner')", [A, UA, B, UB]);
await sql("insert into agent_profiles(user_id,city,currency,country) values ($1,'Columbus','USD','États-Unis'),($2,'Columbus','USD','États-Unis') on conflict (user_id) do update set currency='USD', country='États-Unis'", [UA, UB]);
await sql("insert into platform_members(user_id, role) values ($1,'superadmin')", [UX]);
for (const [t, id, address, price] of [[A, 'manuel-1', '12 Oak Street', 350000], [A, 'manuel-2', '48 Pine Street', 520000], [B, 'hugo-1', '7 Elm Street', 280000]]) await sql("insert into properties(tenant_id,id,address,city,state,zip,type,transaction,status,price,surface,bedrooms,baths,published) values ($1,$2,$3,'Columbus','OH','43215','Maison','Vente','Actif',$4,1800,3,2,true)", [t, id, address, price]);
const [{ id: LEAD }] = await sql("insert into leads(tenant_id,name,email) values ($1,'Nadia Roche','nadia@example.com') returning id", [A]);

const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: API, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLIC_KEY, SUPABASE_SECRET_KEY: SECRET_KEY, ANTHROPIC_API_KEY: 'test-only', MLS_ENCRYPTION_KEY: Buffer.alloc(32, 5).toString('base64'), CRON_SECRET: 'cron-test', RESEND_API_KEY: '' };
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', '39878'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; server.stdout.on('data', (d) => { log += d; }); server.stderr.on('data', (d) => { log += d; });
for (let i = 0; i < 90; i++) { try { await fetch(`${BASE}/auth/login`); break; } catch { await new Promise((r) => setTimeout(r, 1000)); } }
if (process.argv[2] === 'serve') { console.log(`Ouvrez ${BASE}`); await new Promise(() => {}); }

let failed = 0;
/* asked for on purpose, or there before MLS Connect: refusals, html lang and body class set by a script */
const expected = /status of 40[0134]|hydrated but some attributes|Encountered a script tag/;
const problems = [], browser = await chromium.launch({ channel: 'msedge', headless: true });
const open = async (options = {}) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'fr-FR', ...options });
  await context.addInitScript(() => { const s = document.createElement('style'); s.textContent = 'nextjs-portal{display:none}'; document.addEventListener('DOMContentLoaded', () => document.head.append(s)); });
  const page = await context.newPage(); page.setDefaultTimeout(45000);
  page.on('pageerror', (e) => problems.push(`${page.url()}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !expected.test(m.text()) && !/favicon|tiles\.openfreemap/.test(m.location().url)) problems.push(`${page.url()}: ${m.text().slice(0, 400)}`); });
  return page;
};
const login = async (email) => { const page = await open(); await page.goto(`${BASE}/auth/login`); await page.locator('input[name=email]').fill(email); await page.locator('input[name=password]').fill(PASS); await page.locator('form button[type=submit]').click(); await page.waitForURL(/account/); return page; };
const shot = async (page, name) => { await page.waitForTimeout(900); await page.screenshot({ path: `${out}/${name}.png`, fullPage: true }); };
const whole = async (page) => assert.ok(await page.evaluate(() => { const hero = document.querySelector('.hw-hero').getBoundingClientRect(); return ['.hw-hero h1', '.hps.is-hero'].every((q) => { const r = document.querySelector(q).getBoundingClientRect(); return r.top >= hero.top && r.bottom <= hero.bottom; }); }), 'banner cuts its content');
const wide = async (page) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'horizontal overflow');
let current;
const step = async (name, work) => { try { await work(); console.log(`PASS: ${name}`); } catch (e) { failed++; console.log(`FAIL: ${name}\n   ${String(e.message).split('\n').slice(0, 12).join('\n   ')}`); await current?.screenshot({ path: `${out}/echec-${failed}.png`, fullPage: true }).catch(() => {}); } };
const cron = () => fetch(`${BASE}/api/cron/mls`, { headers: { Authorization: 'Bearer cron-test' } }).then((r) => r.json());
const synced = async (ok) => { for (let i = 0; i < 60; i++) { if (await ok()) return; await new Promise((r) => setTimeout(r, 500)); } throw new Error('not synchronised in time'); };
const n = async (where) => (await sql(`select count(*)::int n from properties where ${where}`))[0].n;
const site = (tenant, query = '') => `${BASE}/vitrine/${tenant}${query ? `?${query}` : ''}`;

try {
  const agent = await login('claire@example.com'), visitor = await open(), admin = await open();
  await step('1. all modules off: nothing of the MLS shows anywhere', async () => {
    current = agent;
    assert.equal(await agent.locator('#integrations').count(), 0);
    await agent.goto(`${BASE}/properties`); assert.equal(await agent.getByRole('navigation', { name: 'Propriétés et MLS' }).count(), 0);
    await agent.goto(`${BASE}/website`); assert.equal(await agent.getByRole('link', { name: 'Recherche', exact: true }).count(), 0);
    await agent.goto(`${BASE}/properties/mls`); await agent.waitForURL(/\/properties$/);
    await visitor.goto(site(A)); assert.equal(await visitor.locator('.hps').count(), 0);
    assert.equal((await fetch(`${BASE}/api/cron/mls`)).status, 401); assert.equal((await fetch(`${BASE}/api/admin/mls`)).status, 401);
    assert.equal(await agent.evaluate(() => fetch('/api/admin/mls').then((r) => r.status)), 403);
  });
  const panel = admin.locator('#mls-providers');
  const module = async (label, mode) => { const [saved] = await Promise.all([admin.waitForResponse((r) => r.url().endsWith('/api/admin/mls') && r.request().method() === 'POST'), panel.getByLabel(label, { exact: true }).selectOption(mode)]); assert.equal(saved.status(), 200); await admin.waitForTimeout(700); };
  await step('2. administrator: panel, demonstration configuration, test', async () => {
    current = admin;
    await admin.goto(`${BASE}/admin`); await admin.locator('input[name=email]').fill('admin@example.com'); await admin.locator('input[name=password]').fill(PASS); await admin.locator('button[type=submit]').click();
    await admin.locator('a[href="#integrations"]').first().click(); await panel.getByRole('heading', { name: 'Modules' }).waitFor();
    await panel.getByRole('button', { name: 'Ajouter un MLS' }).click();
    await panel.getByLabel('Nom', { exact: true }).fill('Flexmls démo'); await panel.getByLabel('Environnement').selectOption('demo');
    assert.equal(await panel.getByLabel('Client ID').count(), 0, 'only the useful fields'); await panel.getByLabel('Adresse de HAVEN').fill(BASE);
    await panel.getByRole('button', { name: 'Enregistrer la configuration' }).click(); await panel.getByText('s’attribue à des agents précis').waitFor();
    await panel.locator('form').getByLabel(/Agents concernés/).selectOption(A); await panel.getByRole('button', { name: 'Enregistrer la configuration' }).click();
    await panel.locator('[data-config="Flexmls démo"]').waitFor(); await panel.getByRole('button', { name: 'Tester la connexion' }).click(); await panel.getByText('Aucun appel réel').first().waitFor();
    for (const label of ['HAVEN MLS Connect', 'Authentification Flexmls', 'Synchronisation MLS', 'MLS Explorer']) await module(label, 'on');
    await shot(admin, 'admin-panneau'); assert.ok((await sql("select 1 from audit_events where action like '%MLS%'")).length >= 5);
  });
  await step('3. agent without a MLS assigned: no Flexmls required', async () => {
    const hugo = await login('hugo@example.com'); current = hugo;
    await hugo.goto(`${BASE}/properties`); await hugo.getByText('7 Elm Street').first().waitFor(); assert.equal(await hugo.getByRole('navigation', { name: 'Propriétés et MLS' }).count(), 0);
    await hugo.goto(`${BASE}/account/flexmls`); await hugo.getByText('Aucun MLS disponible').waitFor(); await hugo.context().close();
  });
  await step('4. sign-in: refusal, forged return, then success and first synchronisation', async () => {
    current = agent;
    await agent.goto(`${BASE}/account`); await agent.locator('#integrations a').click(); await agent.getByRole('button', { name: 'Connecter mon compte Flexmls' }).click();
    await agent.getByText('SIMULATION HAVEN').waitFor(); await shot(agent, 'connexion-simulee'); const url = agent.url();
    await agent.getByRole('button', { name: 'Refuser' }).click(); await agent.getByText('refusée par Flexmls ou annulée').waitFor();
    await agent.goto(url); await agent.getByRole('button', { name: 'Autoriser' }).click(); await agent.getByText('a expiré ou ne vient pas de cette session').waitFor();
    await agent.getByRole('button', { name: 'Connecter mon compte Flexmls' }).click(); await agent.getByRole('button', { name: 'Autoriser' }).click(); await agent.getByText('Compte connecté').waitFor();
    await synced(async () => (await n("source='demo'")) === 14); await agent.reload(); await agent.getByText('Terminée').waitFor(); await shot(agent, 'agent-flexmls'); await wide(agent);
  });
  await step('5. own listings: provenance, read only, not publishable yet', async () => {
    await agent.goto(`${BASE}/properties?view=grid`); await agent.getByText('16 bien(s)').waitFor(); assert.equal(await agent.locator('.property-card .badge', { hasText: 'MLS' }).count(), 14); await shot(agent, 'mes-proprietes');
    const [{ id }] = await sql("select id from properties where source='demo' and status='Actif' order by id limit 1");
    await agent.goto(`${BASE}/properties/${id}`); await agent.getByText('Démonstration : annonce fictive').waitFor(); await agent.getByText('ne permet pas de publier').waitFor();
    assert.equal(await agent.getByRole('link', { name: 'Modifier' }).count(), 0); assert.equal(await agent.getByRole('button', { name: /Supprimer/ }).count(), 0); await shot(agent, 'fiche-mls');
    await agent.goto(`${BASE}/properties/${id}/edit`); await agent.waitForURL(new RegExp(`${id}$`));
    await agent.goto(`${BASE}/properties/manuel-1/edit`); await agent.getByRole('button', { name: 'Enregistrer les modifications' }).waitFor();
    assert.ok(!(await agent.evaluate(() => fetch('/properties/export').then((r) => r.text()))).includes('Bien fictif'));
  });
  await step('6. MLS Explorer: filters, pages, saved search, follow, lead', async () => {
    await agent.goto(`${BASE}/properties/mls`); await agent.getByText(/annonce\(s\) dans MLS/).waitFor(); await shot(agent, 'explorer'); await wide(agent);
    assert.equal(await agent.getByLabel('Jardin').count(), 0, 'unsupported filter hidden');
    const total = Number.parseInt(await agent.locator('.table-foot .small').innerText(), 10); assert.ok(total > 200);
    await agent.getByLabel('Ville, quartier, code postal ou adresse').fill('Miami'); await agent.getByLabel('Chambres').selectOption('3'); await agent.getByRole('button', { name: 'Rechercher', exact: true }).click(); await agent.waitForURL(/lieu=Miami/);
    await agent.waitForFunction((t) => Number.parseInt(document.querySelector('.table-foot .small').textContent, 10) < t, total);
    for (const text of await agent.locator('.property-card .muted.small').allInnerTexts()) if (text.includes('·')) assert.match(text, /Miami/);
    await agent.getByLabel('Nom de cette recherche').fill('Miami familial'); await agent.getByRole('button', { name: 'Enregistrer la recherche' }).click(); await agent.getByRole('link', { name: 'Miami familial' }).waitFor();
    await agent.getByRole('button', { name: 'Suivre' }).first().click(); await agent.getByText('Suivie', { exact: true }).first().waitFor();
    await agent.locator('.property-card', { hasText: 'Suivie' }).locator('a').first().click(); await agent.getByRole('button', { name: 'Ne plus suivre' }).waitFor();
    await agent.getByLabel('Lead', { exact: true }).selectOption(LEAD); await agent.getByRole('button', { name: 'Associer' }).click(); await agent.getByRole('link', { name: 'Nadia Roche' }).waitFor(); await shot(agent, 'annonce-marche');
    await agent.getByLabel('Note privée').fill('À montrer samedi'); await agent.getByRole('button', { name: 'Enregistrer la note' }).click(); await agent.waitForTimeout(1500);
    await agent.goto(`${BASE}/properties/saved`); await agent.getByText('À montrer samedi').waitFor(); await shot(agent, 'suivies');
    await agent.goto(`${BASE}/leads/${LEAD}`); await agent.getByText('MLS et alertes').waitFor(); assert.equal(await n("source='demo'"), 14, 'followed listings do not count as own');
  });
  await step('7. HAVEN Property Search on the five models, without any MLS', async () => {
    current = visitor;
    await module('HAVEN Property Search', 'on'); await module('HAVEN Smart Matching', 'on');
    for (const model of ['prestige', 'luxury', 'modern', 'minimal', 'corporate']) {
      await sql("update tenants set website = coalesce(website,'{}') || jsonb_build_object('layout',$1::text,'template',$1::text) where id=$2", [model, B]);
      await sql('update sites set template_id=$1, template_version=1 where tenant_id=$2', [model, B]).catch(() => {});
      await visitor.goto(site(B)); await visitor.locator('.hps.is-hero').waitFor(); await shot(visitor, `site-${model}`); await whole(visitor); await wide(visitor);
      await visitor.goto(site(B, 'view=properties')); await visitor.getByText('1 bien trouvé').waitFor(); await shot(visitor, `recherche-${model}`); await wide(visitor);
    }
    await visitor.goto(site(B)); await visitor.locator('.hps.is-hero [name=lieu]').fill('43215'); await visitor.locator('.hps.is-hero [name=prix_max]').fill('300000'); await visitor.getByRole('button', { name: 'Rechercher les biens' }).click(); await visitor.getByText('1 bien trouvé').waitFor();
    await visitor.goto(site(B, 'view=properties&q=columbus&max=100')); await visitor.getByText('Aucun bien ne correspond').waitFor();
    const phone = await open({ viewport: { width: 390, height: 844 } }); await phone.goto(site(B, 'view=properties')); await phone.getByText('1 bien trouvé').waitFor(); await shot(phone, 'recherche-mobile'); await wide(phone); await phone.goto(site(B)); await shot(phone, 'site-mobile'); await whole(phone); await wide(phone); await phone.context().close();
    const english = await open({ locale: 'en-US' }); await english.goto(site(B, 'view=properties')); await english.locator('button', { hasText: 'Create my alert' }).waitFor({ state: 'attached' }); await english.context().close();
  });
  const [{ id: CFG }] = await sql('select id from mls_configs');
  await step('8. IDX rights given by the administrator, then publication by the agent', async () => {
    current = admin;
    await panel.locator('[data-config]').getByRole('button', { name: 'Modifier' }).click(); await panel.getByLabel(/Rôle de la clé/).selectOption('idx');
    await panel.getByLabel(/Publier les annonces/).check(); await panel.getByLabel(/Rechercher dans tout le MLS/).check(); await panel.getByRole('button', { name: 'Enregistrer la configuration' }).click(); await panel.getByText('Indiquez la référence de l’accord').waitFor();
    await panel.getByLabel('Référence de l’accord MLS').fill('TEST-1'); await panel.getByRole('button', { name: 'Enregistrer la configuration' }).click(); await panel.getByRole('button', { name: 'Ajouter un MLS' }).waitFor();
    await panel.getByRole('button', { name: 'Tester la connexion' }).click(); await panel.getByText('Aucun appel réel').first().waitFor(); await module('HAVEN IDX Connect', 'on');
    current = agent; const [{ id }] = await sql("select id from properties where source='demo' and status='Actif' order by id limit 1");
    await agent.goto(`${BASE}/properties/${id}`); await agent.getByRole('button', { name: 'Publier' }).click(); await agent.getByRole('button', { name: 'Dépublier' }).waitFor(); assert.equal(await n("source='demo' and published"), 1);
    current = visitor; await visitor.goto(site(A, 'view=properties')); await visitor.getByText('3 biens trouvés').waitFor(); await visitor.getByText(/Proposé par Demo Realty/).waitFor(); await visitor.getByText(/texte officiel du MLS/).waitFor();
    await visitor.goto(site(A, `view=detail&id=${id}`)); await visitor.getByText(/Proposé par Demo Realty/).waitFor(); assert.ok(!(await visitor.content()).includes('CONFIDENTIEL'));
  });
  await step('8b. micropage: the published MLS listing and its notices', async () => {
    current = visitor;
    await sql("insert into micropages(tenant_id,template_id,template_version,draft,published) select $1, template_id, version, '{}', '{\"name\":\"Claire Martin\"}' from template_versions where template_id like 'micropage-%' order by template_id limit 1", [A]);
    await sql("update template_versions set status='published' where template_id like 'micropage-%'"); await sql("update sites set site_type='micropage' where tenant_id=$1", [A]);
    await visitor.goto(site(A)); await visitor.locator('.mp').first().waitFor(); await visitor.getByText(/Proposé par Demo Realty/).first().waitFor(); await visitor.getByText(/texte officiel du MLS/).first().waitFor(); await shot(visitor, 'micropage'); await wide(visitor);
    await sql("update sites set site_type='website' where tenant_id=$1", [A]);
  });
  await step('8c. another agent reaches nothing of it', async () => {
    const hugo = await login('hugo@example.com'); current = hugo; const [{ id }] = await sql("select id from properties where source='demo' and published limit 1"), [{ ref_id }] = await sql('select id ref_id from mls_listings limit 1');
    for (const path of [`/properties/${id}`, `/leads/${LEAD}`]) { await hugo.goto(BASE + path); assert.ok(!/DEMO-|Nadia Roche|Riverside|Oakwood/.test(await hugo.locator('body').innerText()), path); }
    await hugo.goto(`${BASE}/properties/mls/${ref_id}`); await hugo.waitForURL(/\/properties$/);
    const direct = await fetch(`${API}/rest/v1/mls_listings?select=id`, { headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${UB}` } }); const rows = await direct.json(); assert.ok(!Array.isArray(rows) || rows.length === 0);
    for (const table of ['mls_secrets', 'mls_oauth_states', 'mls_configs']) { const r = await fetch(`${API}/rest/v1/${table}?select=*`, { headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${UA}` } }); const body = await r.json(); assert.ok(!Array.isArray(body) || body.length === 0, table); }
    await hugo.context().close();
  });
  await step('9. site settings: search the whole MLS', async () => {
    current = agent; await agent.goto(`${BASE}/website?tab=recherche`); await agent.getByLabel(/Hybride/).check(); await agent.getByRole('button', { name: 'Enregistrer' }).click(); await agent.getByText('Réglages enregistrés').waitFor(); await shot(agent, 'reglages-site'); await wide(agent);
    current = visitor; await visitor.goto(site(A, 'view=properties')); await visitor.getByText(/Autres biens du MLS/).waitFor(); await shot(visitor, 'idx-resultats'); await wide(visitor);
    const total = Number.parseInt(await visitor.locator('.hw-list-toolbar [role=status]').innerText(), 10); assert.ok(total > 200);
    const seen = new Set(); for (let p = 1; p <= Math.ceil(total / 12); p++) { const html = await (await fetch(site(A, `view=properties&page=${p}`))).text(); for (const [, key] of html.matchAll(/<article class="hw-property"[^>]*>.*?href="[^"]*(?:mls|id)=([^"&]+)"/gs)) { assert.ok(!seen.has(key), `twice: ${key}`); seen.add(key); } }
    assert.equal(seen.size, total, 'counter = listings really shown');
    await visitor.locator('.hps-map summary').click(); await visitor.waitForTimeout(1500);
  });
  const robots = async (query, tenant = A) => (await (await fetch(site(tenant, query))).text()).match(/<meta name="robots" content="([^"]*)"/)?.[1];
  await step('9b. search engines: own pages open; searches, previews and MLS pages closed', async () => {
    assert.equal(await robots('', B), 'index, follow'); assert.equal(await robots('view=properties', B), 'index, follow'); assert.equal(await robots('view=detail&id=hugo-1', B), 'index, follow');
    assert.match(await (await fetch(site(B))).text(), /<title>[^<]+<\/title>/, 'the page keeps its title');
    for (const query of ['view=properties&lieu=x', 'view=detail&id=absent', 'view=properties&page=2', 'apercu=micropage', 'view=inconnue']) assert.equal(await robots(query, B), 'noindex, nofollow', query);
    const html = await (await fetch(site(A, 'view=properties'))).text(), [, key] = html.match(/mls=([^"&]+)/); assert.equal(await robots('view=properties'), 'noindex, nofollow'); assert.equal(await robots(`view=detail&mls=${key}`), 'noindex, nofollow');
    assert.equal(await robots('view=contact', B), 'index, follow');
    await sql('update mls_configs set allow_indexing=true where id=$1', [CFG]); assert.equal(await robots(`view=detail&mls=${key}`), 'noindex, nofollow', 'never a demonstration'); await sql('update mls_configs set allow_indexing=false where id=$1', [CFG]);
    assert.match(await robots('', '99999999-9999-4999-8999-999999999999'), /^noindex/);
  });
  await step('9c. MLS alone: site and micropage, logo and office on each card, outage told plainly', async () => {
    current = agent; await agent.goto(`${BASE}/website?tab=recherche`); await agent.getByLabel(/IDX seul/).check(); await agent.getByRole('button', { name: 'Enregistrer' }).click(); await agent.getByText('Réglages enregistrés').waitFor(); assert.equal((await sql('select site_mode from mls_site_settings where tenant_id=$1', [A]))[0].site_mode, 'idx_only');
    current = visitor; await visitor.goto(site(A, 'view=properties')); await visitor.locator('article.hw-property').first().waitFor(); await shot(visitor, 'idx-seul'); await wide(visitor);
    assert.equal(await visitor.getByText('12 Oak Street').count(), 0); assert.equal(await visitor.getByText(/Autres biens du MLS/).count(), 0); assert.equal(await visitor.locator('article a[href*="view=detail&id="]').count(), 0); assert.equal(await visitor.locator('article .hps-logo').count(), 12);
    await sql("update sites set site_type='micropage' where tenant_id=$1", [A]); await visitor.goto(site(A, 'view=properties')); await visitor.locator('.mp-card').first().waitFor(); assert.equal(await visitor.locator('.mp-card').count(), 12); assert.equal(await visitor.locator('.mp-card[href*="mls="]').count(), 12); await shot(visitor, 'idx-seul-micropage'); await wide(visitor);
    await sql("update mls_configs set demo='{\"failure\":\"down\"}' where id=$1", [CFG]);
    await visitor.goto(site(A, 'view=properties&prix_min=4321')); await visitor.getByText('La recherche est momentanément indisponible').waitFor(); assert.equal(await visitor.locator('.mp-card').count(), 0);
    await sql("update sites set site_type='website' where tenant_id=$1", [A]); await visitor.goto(site(A, 'view=properties&prix_min=4321')); await visitor.getByText('La recherche est momentanément indisponible').waitFor(); assert.equal(await visitor.getByText('seuls les biens de votre agent').count(), 0); assert.equal(await visitor.getByText('0 bien trouvé').count(), 0); await shot(visitor, 'idx-seul-panne');
    await sql("update mls_configs set demo='{}' where id=$1", [CFG]); await sql("update mls_site_settings set site_mode='idx' where tenant_id=$1", [A]);
  });
  await step('9d. administrator: status codes saved, currency locked once agents are connected', async () => {
    current = admin; const edit = () => panel.locator('[data-config="Flexmls démo"]').getByRole('button', { name: 'Modifier' }).click(), save = () => panel.getByRole('button', { name: 'Enregistrer la configuration' }).click();
    await panel.getByRole('button', { name: 'Ajouter un MLS' }).click(); await panel.getByLabel('Nom', { exact: true }).fill('Autre MLS'); await panel.getByLabel('Client ID').fill('x'); await panel.getByLabel('Adresse de HAVEN').fill(BASE); await panel.getByLabel('Statuts MLS « Actif »').fill('Active, Coming Soon'); await save(); await panel.locator('[data-config="Autre MLS"]').waitFor();
    assert.deepEqual((await sql("select mapping from mls_configs where name='Autre MLS'"))[0].mapping.statuses, { Actif: ['Active', 'Coming Soon'] }); await edit(); await panel.getByLabel('Devise').fill('EUR'); await save(); await panel.getByText('Des agents sont connectés').waitFor();
    await panel.getByLabel('Devise').fill('USD'); await save(); await panel.getByRole('button', { name: 'Ajouter un MLS' }).waitFor(); await sql("delete from mls_configs where name='Autre MLS'");
  });
  await sql('delete from mls_visitor_usage');
  await step('10. visit request for a listing of another agency', async () => {
    await visitor.goto(site(A, 'view=properties&page=2')); await visitor.locator('article a[href*="mls="]').first().click(); await visitor.getByRole('button', { name: 'Demander une visite' }).waitFor(); await shot(visitor, 'idx-fiche');
    await visitor.getByLabel('Prénom').fill('Paul'); await visitor.getByLabel('Nom', { exact: true }).fill('Garnier'); await visitor.getByLabel('Adresse e-mail').fill('paul@example.com'); await visitor.locator('#demande [name=consent]').check(); await visitor.getByRole('button', { name: 'Demander une visite' }).click(); await visitor.getByText('Votre demande a bien été envoyée').waitFor();
    const [row] = await sql("select i.kind, i.message, i.details from inquiries i join leads l on l.id=i.lead_id where l.email='paul@example.com'"); assert.equal(row.kind, 'Visite'); assert.match(row.message, /Annonce MLS n° DEMO-/);
  });
  await step('11. alert: saved, no false news, then a new listing makes a task', async () => {
    await visitor.goto(site(A, 'view=properties&lieu=Westerville')); await visitor.locator('#alerte summary').click();
    await visitor.locator('#alerte [name=first]').fill('Inès'); await visitor.locator('#alerte [name=last]').fill('Lambert'); await visitor.locator('#alerte [name=email]').fill('ines@example.com'); await visitor.locator('#alerte [name=consent]').check(); await visitor.getByRole('button', { name: 'Créer mon alerte' }).click(); await visitor.getByText('Votre alerte est enregistrée').waitFor(); await shot(visitor, 'alerte');
    await synced(async () => (await sql('select checked_at from property_alerts'))[0]?.checked_at); assert.equal((await sql("select 1 from tasks where title like 'Proposer%'")).length, 0);
    await sql("insert into properties(tenant_id,id,address,city,type,transaction,status,price,published) values ($1,'nouveau','5 Uptown Lane','Westerville','Maison','Vente','Actif',400000,true)", [A]);
    await sql("update property_alerts set checked_at=now()-interval '1 hour'"); const run = await cron(); assert.equal(run.alerts.found, 1, JSON.stringify(run));
    assert.equal((await sql("select title from tasks where title like 'Proposer%'"))[0].title, 'Proposer 5 Uptown Lane, Westerville à Inès Lambert'); await cron(); assert.equal((await sql("select 1 from tasks where title like 'Proposer%'")).length, 1);
    const [{ token }] = await sql('select token from property_alerts'); await visitor.goto(`${BASE}/alertes/${token}`); await visitor.getByRole('button', { name: 'Arrêter cette alerte' }).click(); await visitor.getByText('Cette alerte est arrêtée').waitFor(); assert.equal((await sql('select active from property_alerts'))[0].active, false);
  });
  // One form on the five micropage models: the agent's listings, the other agencies, alerts, visits.
  const models = (await sql("select template_id id, renderer from template_versions where template_id like 'micropage-%' order by 2")).map((row) => [row.id, row.renderer]);
  const wear = (id) => sql('update micropages set template_id=$1, template_version=(select max(version) from template_versions where template_id=$1) where tenant_id=$2', [id, A]);
  await step('11b. micropage: whole MLS and alerts on the five models, one form', async () => {
    current = visitor; assert.equal(models.length, 5); await sql("update sites set site_type='micropage' where tenant_id=$1", [A]);
    const phone = await open({ viewport: { width: 390, height: 844 } });
    for (const [id, model] of models) {
      await wear(id); await visitor.goto(site(A)); await visitor.locator(`.mp[data-model=${model}]`).waitFor(); assert.equal(await visitor.locator('form[role=search]').count(), 1);
      await visitor.goto(site(A, 'view=properties')); await visitor.getByRole('heading', { name: /Les biens de votre agent/ }).waitFor(); await visitor.getByRole('heading', { name: /Autres biens du MLS/ }).waitFor();
      assert.equal(await visitor.locator('form[role=search]').count(), 1); assert.equal(await visitor.locator('.mp-card').count(), 12); await visitor.getByText(/texte officiel du MLS/).waitFor(); await shot(visitor, `micropage-mls-${model}`); await wide(visitor);
      const others = visitor.locator('.mp-card[href*="mls="]'); for (const text of await others.allInnerTexts()) assert.match(text, /Proposé par .+ · MLS DEMO-/);
      await others.first().click(); await visitor.getByText(/Proposé par/).first().waitFor(); assert.ok(!(await visitor.content()).includes('CONFIDENTIEL')); await shot(visitor, `micropage-fiche-${model}`); await wide(visitor);
      current = phone; await phone.goto(site(A, 'view=properties')); await phone.locator('#alerte summary').click(); await shot(phone, `micropage-mobile-${model}`); await wide(phone); await phone.locator('.mp-card[href*="mls="]').first().click(); await phone.locator('.mp-detail').waitFor(); await shot(phone, `micropage-mobile-fiche-${model}`); await wide(phone); current = visitor;
    }
    await phone.context().close();
    const read = (html) => [...html.matchAll(/class="mp-card" href="[^"]*?(?:mls|;id|\?id)=([^"&]+)/g)].map(([, key]) => key);
    const first = await (await fetch(site(A, 'view=properties'))).text(), total = Number(first.match(/(\d+) biens trouvés/)[1]), seen = new Set(); assert.ok(total > 200);
    for (let p = 1; p <= Math.ceil(total / 12); p++) for (const key of read(await (await fetch(site(A, `view=properties&page=${p}`))).text())) { assert.ok(!seen.has(key), `twice: ${key}`); seen.add(key); }
    assert.equal(seen.size, total, 'counter = listings really shown');
    assert.equal(read(await (await fetch(site(A, 'view=properties&page=999'))).text()).length, total % 12 || 12, 'beyond the last page');
  });
  await step('11c. micropage: the form, an area and a drawn zone search the MLS too', async () => {
    await visitor.goto(site(A)); await visitor.locator('[name=lieu]').fill('Miami'); await visitor.getByRole('button', { name: 'Rechercher les biens' }).click(); await visitor.waitForURL(/lieu=Miami/); await visitor.getByRole('heading', { name: /Autres biens du MLS/ }).waitFor();
    for (const text of await visitor.locator('.mp-card[href*="mls="] .mp-place').allInnerTexts()) assert.match(text, /Miami/);
    await visitor.locator('.mp-card[href*="mls="]').first().click(); await visitor.getByRole('link', { name: 'Résultats de recherche' }).click(); await visitor.waitForURL(/view=properties.*lieu=Miami/);
    await visitor.goto(site(A, 'view=properties')); await visitor.locator('.mp-chips a', { hasText: 'Columbus' }).first().click(); await visitor.getByRole('heading', { name: /Autres biens du MLS/ }).waitFor(); for (const text of await visitor.locator('.mp-card .mp-place').allInnerTexts()) assert.match(text, /Columbus/);
    await visitor.goto(site(A, 'view=properties&zone=40.2_-83.2_40.2_-82.8_39.9_-82.8_39.9_-83.2')); await visitor.getByRole('heading', { name: /Autres biens du MLS/ }).waitFor(); for (const text of await visitor.locator('.mp-card[href*="mls="] .mp-place').allInnerTexts()) assert.match(text, /Columbus|Dublin|Westerville/);
    await visitor.goto(site(A, 'view=properties&equip=jardin')); await visitor.getByText('Le MLS ne connaît pas').waitFor();
    await visitor.goto(site(A, 'view=properties&prix_min=900&prix_max=100')); await visitor.getByRole('heading', { name: 'Le prix minimum dépasse' }).waitFor();
    await visitor.goto(site(A, 'view=detail&mls=inconnue')); await visitor.getByText('Ce bien n’est plus disponible').waitFor();
    const english = await open({ locale: 'en-US' }); await english.goto(site(A, 'view=properties')); await english.getByText('Create my alert').waitFor({ state: 'attached' }); await english.getByText('The map shows your agent’s listings').waitFor(); assert.ok(!/Autres biens|Proposé par/.test(await english.locator('body').innerText())); await english.context().close();
  });
  await step('11d. micropage: visit request and alert reach the agent', async () => {
    await sql('delete from public_form_hits');
    await visitor.goto(site(A, 'view=properties&lieu=Miami')); await visitor.locator('.mp-card[href*="mls="]').first().click(); await visitor.locator('.mp-detail').waitFor(); await visitor.locator('[data-mp-open=visite]:visible').first().click();
    const box = visitor.getByRole('dialog'); assert.match(await box.locator('[name=property]').inputValue(), /^mls:/); await shot(visitor, 'micropage-visite');
    await box.locator('[name=date]').fill(new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10)); await box.locator('[name=time]').fill('10:30'); await box.locator('[name=name]').fill('Marc Olin'); await box.locator('[name=email]').fill('marc@example.com'); await box.locator('[name=phone]').fill('6145550100'); await box.locator('[name=message]').fill('Je souhaite visiter.'); await box.locator('[name=consent]').check(); await visitor.waitForTimeout(1600); await box.getByRole('button', { name: 'Envoyer ma demande' }).click(); await box.getByText('Votre demande a bien été envoyée').waitFor();
    const [row] = await sql("select i.kind, i.message, i.property_id, i.details from inquiries i join leads l on l.id=i.lead_id where l.email='marc@example.com'"); assert.equal(row.kind, 'Visite'); assert.equal(row.property_id, null); assert.match(row.message, /Annonce MLS n° DEMO-/); assert.match(row.details.mlsNumber, /^DEMO-/);
    await visitor.goto(site(A, 'view=properties&lieu=Miami&prix_max=900000')); await visitor.locator('#alerte summary').click(); await visitor.locator('#alerte [name=first]').fill('Lina'); await visitor.locator('#alerte [name=last]').fill('Moreau'); await visitor.locator('#alerte [name=email]').fill('lina@example.com'); await visitor.locator('#alerte [name=consent]').check(); await visitor.getByRole('button', { name: 'Créer mon alerte' }).click(); await visitor.getByText('Votre alerte est enregistrée').waitFor(); await shot(visitor, 'micropage-alerte');
    const [saved] = await sql("select a.query from property_alerts a join leads l on l.id=a.lead_id where l.email='lina@example.com'"); assert.match(saved.query, /lieu=Miami/); assert.match(saved.query, /prix_max=900000/);
  });
  await step('11e. micropage: MLS down, then modules off: its own search only', async () => {
    await sql("update mls_configs set demo='{\"failure\":\"down\"}' where id=$1", [CFG]); await visitor.goto(site(A, 'view=properties&prix_min=1234')); await visitor.getByText('momentanément indisponible').waitFor(); assert.ok(await visitor.locator('.mp-card').count() > 0); await sql("update mls_configs set demo='{}' where id=$1", [CFG]);
    await module('HAVEN IDX Connect', 'off'); await module('HAVEN Smart Matching', 'off');
    await visitor.goto(site(A, 'view=properties')); await visitor.locator('.mp-card').first().waitFor(); assert.equal(await visitor.locator('#alerte, .mp-found > h2, .mp-card[href*="mls="]').count(), 0); await visitor.goto(site(A, 'view=detail&mls=x')); await visitor.getByText('Ce bien n’est plus disponible').waitFor();
    await module('HAVEN IDX Connect', 'on'); await module('HAVEN Smart Matching', 'on'); await sql("update sites set site_type='website' where tenant_id=$1", [A]);
  });
  await step('12. MLS out of order: CRM and site keep working', async () => {
    await sql("update mls_configs set demo='{\"failure\":\"down\"}' where id=$1", [CFG]);
    current = visitor; await visitor.goto(site(A, 'view=properties&lieu=Columbus&prix_min=1000')); await visitor.getByText('momentanément indisponible').waitFor(); await visitor.getByText('12 Oak Street').first().waitFor();
    current = agent; await agent.goto(`${BASE}/properties/mls?lieu=Dublin&prix_min=1000`); await agent.getByText('Le MLS est momentanément indisponible').waitFor(); await agent.goto(`${BASE}/properties`); await agent.getByText('12 Oak Street').first().waitFor();
    await sql("update mls_configs set demo='{}' where id=$1", [CFG]);
  });
  await step('13. rights withdrawn: MLS listings leave the site at once', async () => {
    current = visitor; await sql('update mls_configs set suspended=true where id=$1', [CFG]); await visitor.goto(site(A, 'view=properties')); await visitor.getByText('3 biens trouvés').waitFor(); assert.equal(await visitor.getByText(/Proposé par/).count(), 0); await sql('update mls_configs set suspended=false where id=$1', [CFG]);
  });
  await step('14. scheduler: new, changed and withdrawn listings, without a browser', async () => {
    await sql("update mls_connections set last_sync_at=now()-interval '1 hour'"); await sql("update mls_configs set demo=$1 where id=$2", [JSON.stringify({ fresh: 1, at: new Date(Date.now() - 5000).toISOString() }), CFG]);
    const run = await cron(); assert.ok(run.jobs >= 1, JSON.stringify(run)); assert.equal(await n("source='demo'"), 15);
    const prices = async () => JSON.stringify(await sql("select id, price from properties where source='demo' order by id")), old = await prices(), again = async (demo) => { await sql("update mls_connections set last_sync_at=now()-interval '1 hour', last_reconcile_at=null"); await sql('update mls_configs set demo=$1 where id=$2', [JSON.stringify({ fresh: 1, ...demo, at: new Date(Date.now() - 5000).toISOString() }), CFG]); await cron(); };
    await again({ price: 1 }); assert.notEqual(await prices(), old, 'price changed in the MLS'); await again({ price: 1, removed: 1 }); assert.equal(await n("source='demo'"), 14, 'listing withdrawn from the MLS');
  });
  await step('15. disconnection: MLS gone, manual listings intact', async () => {
    current = agent; await agent.goto(`${BASE}/account/flexmls`); await agent.getByRole('button', { name: 'Déconnecter' }).click(); await agent.getByRole('dialog').getByRole('button', { name: 'Déconnecter' }).click(); await agent.getByText('Compte déconnecté').waitFor();
    assert.equal(await n("source='demo'"), 0); assert.equal(await n("source='manual'"), 4); assert.equal((await sql('select 1 from mls_secrets')).length, 0); assert.equal((await sql('select 1 from mls_listings')).length, 0);
  });
  await step('no secret reaches a page nor the server log', async () => {
    for (const path of ['/properties', '/account/flexmls', '/website?tab=recherche']) { await agent.goto(BASE + path); assert.ok(!/demo-access|demo-refresh|v1\.[A-Za-z0-9_-]{16}\./.test(await agent.content())); }
    assert.ok(!/demo-access|demo-refresh|Bearer /.test(log), 'server log');
  });
  await step('no browser error', async () => assert.deepEqual([...new Set(problems)], []));
  await step('no unsupported request', async () => assert.deepEqual([...new Set(api.unsupported)].filter((x) => !x.includes('/auth/v1/admin/users')), []));
} finally { fs.writeFileSync(`${out}/server.log`, log); await browser.close(); server.kill(); await api.stop(); }
console.log(failed ? `${failed} échec(s)` : 'Tout est bon (démonstration ; API réelle non testée)');
process.exit(failed ? 1 : 0);
