// Platform Admin in a real browser, against the local fake Supabase (never production).
//   node tests/admin-ui.mjs          run the checks, screenshots in test-results/admin-ui
//   node tests/admin-ui.mjs serve    keep it open: http://127.0.0.1:39874/admin (admin@example.com / Motdepasse1!)
//   HAVEN_OUT=folder                 write the screenshots and the texts of every page elsewhere
//   HAVEN_COMPARE=folder             check that no text of that earlier run has disappeared
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';
import { PUBLIC_KEY, SECRET_KEY, startFakeSupabase } from './fake-supabase.mjs';

const API = 'http://127.0.0.1:39891', BASE = 'http://127.0.0.1:39874', PASS = 'Motdepasse1!';
const out = process.env.HAVEN_OUT || 'test-results/admin-ui', compare = process.env.HAVEN_COMPARE;
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });

const api = await startFakeSupabase(39890);
// The real auth.role() reads the token, so it also answers inside `security definer` functions.
await api.db.exec("create or replace function auth.role() returns text language sql stable as $$ select current_setting('role') $$");
const sql = async (text, params) => (await api.db.query(text, params)).rows;

// The fake has no account administration: this proxy adds the part the Admin uses.
const accounts = new Map();
const account = async (id, email) => { await api.addUser(id, email, PASS); accounts.set(id, email); };
const proxy = http.createServer(async (request, response) => {
  const chunks = []; for await (const chunk of request) chunks.push(chunk);
  const body = Buffer.concat(chunks), url = new URL(request.url, API);
  const reply = (status, json) => { response.writeHead(status, { 'content-type': 'application/json' }); response.end(JSON.stringify(json)); };
  const view = (id) => ({ id, email: accounts.get(id), aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' });
  if (url.pathname.startsWith('/auth/v1/admin/users')) {
    const id = url.pathname.split('/')[5];
    if (request.method === 'GET') return id ? reply(200, view(id)) : reply(200, { users: [...accounts.keys()].map(view), aud: 'authenticated' });
    if (request.method === 'POST') { const made = randomUUID(); await account(made, JSON.parse(body).email); return reply(200, view(made)); }
    if (request.method === 'PUT') { const next = JSON.parse(body); if (next.email) accounts.set(id, next.email); return reply(200, view(id)); }
    return reply(200, {});
  }
  const headers = { ...request.headers }; delete headers.host; delete headers.connection; delete headers['content-length'];
  const answer = await fetch(`http://127.0.0.1:39890${request.url}`, { method: request.method, headers, body: ['GET', 'HEAD'].includes(request.method) ? undefined : body });
  const copied = Object.fromEntries([...answer.headers].filter(([key]) => !['transfer-encoding', 'content-encoding', 'content-length', 'connection'].includes(key)));
  response.writeHead(answer.status, copied); response.end(Buffer.from(await answer.arrayBuffer()));
});
await new Promise((done) => proxy.listen(39891, '127.0.0.1', done));

const uuid = (n) => `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`;
const day = (n) => new Date(Date.UTC(2026, 10, 1) + n * 864e5).toISOString();
await account(uuid(901), 'admin@example.com'); await account(uuid(902), 'finance@example.com'); await account(uuid(903), 'analyste@example.com'); await account(uuid(904), 'support@example.com');
await sql("insert into platform_members(user_id,role,name,status) values ($1,'superadmin','Camille Laurent','Actif'),($2,'finance','Inès Fabre','Actif'),($3,'analyst','Paul Girard','Actif'),($4,'support','Léo Marchand','Suspendu')", [901, 902, 903, 904].map(uuid));
const agents = [
  ['Alex Morgan', 'Morgan Estates', 'Los Angeles, CA', 'Premium', 'Actif', 'Actif'], ['Sarah Wilson', 'Wilson Realty', 'Austin, TX', 'Standard', 'Actif', 'Actif'],
  ['David Miller', 'Miller & Associates', 'Columbus, OH', 'Team', 'Actif', 'Impayé'], ['Claire Martin', 'Agence des Quais', 'Bordeaux', 'Premium', 'Actif', 'Actif'],
  ['Hugo Petit', 'Petit Immobilier', 'Lyon', 'Standard', 'Essai', 'Essai'], ['Nadia Roche', 'Roche Patrimoine International', 'Genève', 'Team', 'Actif', 'Actif'],
  ['Marc Olivier', 'Olivier Conseil', 'Nantes', 'Standard', 'Suspendu', 'Impayé'], ['Julie Caron', 'Caron & Filles', 'Lille', 'Premium', 'Essai', 'Essai'],
  ['Samuel Reed', 'Reed Properties', 'Miami, FL', 'Standard', 'Résilié', 'Annulé'], ['Karim Benali', 'Benali Résidences', 'Casablanca', 'Premium', 'Actif', 'Actif'],
];
for (const [i, [name, company, city, plan, status, subscription]] of agents.entries()) {
  const id = uuid(i + 1), slug = company.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const domains = { 0: [{ id: 'd1', name: 'morganestates.com', status: 'verified' }], 3: [{ id: 'd2', name: 'agencedesquais.fr', status: 'pending' }] }[i] ?? [];
  await sql('insert into tenants(id,name,company,email,city,plan,status,subscription,renewal,created_at,website) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [id, name, company, `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com`, city, plan, status, subscription, day(70 + i).slice(0, 10), day(-90 + i), JSON.stringify({ slug, enabled: i !== 7, domains })]);
  await sql('insert into sites(tenant_id,slug,enabled,suspended) values ($1,$2,true,$3) on conflict (tenant_id) do update set slug=excluded.slug, suspended=excluded.suspended', [id, slug, i === 6]);
  for (let n = 0; n < (i * 3) % 7; n++) await sql("insert into properties(tenant_id,id,address,city,type,transaction,status,price,published) values ($1,$2,'1 rue du Port',$3,'Maison','Vente','Actif',300000,$4)", [id, `b${i}-${n}`, city, n % 2 === 0]);
  for (let n = 0; n < (i * 5) % 9; n++) await sql('insert into leads(tenant_id,name,email) values ($1,$2,$3)', [id, `Contact ${n}`, `c${i}-${n}@example.com`]);
}
for (const [id, who, amount, status, at] of [['HV-1048', 0, 59, 'Payée', 40], ['HV-1047', 5, 99, 'Payée', 38], ['HV-1046', 2, 99, 'Impayé', 30], ['HV-1045', 6, 29, 'Impayé', 28], ['HV-1044', 3, 59, 'Payée', 20], ['HV-1043', 9, 59, 'En attente', 18], ['HV-1042', 8, 29, 'Annulée', 5], ['HV-1041', 1, 1290.5, 'Payée', 2]]) await sql('insert into invoices(id,tenant_id,amount,status,issued_at,due) values ($1,$2,$3,$4,$5,$6)', [id, uuid(who + 1), amount, status, day(at).slice(0, 10), day(at + 15).slice(0, 10)]);
for (const [id, who, subject, priority, status] of [['TK-31', 2, 'Moyen de paiement refusé', 'Urgente', 'Ouvert'], ['TK-30', 3, 'Aide à la configuration du domaine', 'Haute', 'En cours'], ['TK-29', 0, 'Question sur les visites', 'Normale', 'Résolu'], ['TK-28', 4, 'Importer mes contacts', 'Basse', 'Ouvert']]) await sql('insert into support_tickets(id,tenant_id,subject,priority,status) values ($1,$2,$3,$4,$5)', [id, uuid(who + 1), subject, priority, status]);
for (const [i, [action, target]] of [['Compte agent créé', 'claire.martin@example.com'], ['Tarif modifié', 'Premium'], ['Facture créée', 'HV-1048'], ['Site · Suspendu', 'olivier-conseil'], ['Ticket mis à jour', 'TK-30'], ['Abonnement modifié', 'Miller & Associates'], ['MLS · Module modifié', 'HAVEN Property Search']].entries()) await sql('insert into audit_events(actor,action,target,created_at) values ($1,$2,$3,$4)', [uuid(901), action, target, day(30 + i)]);

const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: API, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLIC_KEY, SUPABASE_SECRET_KEY: SECRET_KEY, ANTHROPIC_API_KEY: 'test-only', MLS_ENCRYPTION_KEY: Buffer.alloc(32, 5).toString('base64'), CRON_SECRET: 'cron-test', RESEND_API_KEY: '' };
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', '39874'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; server.stdout.on('data', (d) => { log += d; }); server.stderr.on('data', (d) => { log += d; });
for (let i = 0; i < 90; i++) { try { await fetch(`${BASE}/admin`); break; } catch { await new Promise((r) => setTimeout(r, 1000)); } }
if (process.argv[2] === 'serve') { console.log(`Ouvrez ${BASE}/admin — admin@example.com / ${PASS}`); await new Promise(() => {}); }

let failed = 0, page;
const only = process.argv[2] && new RegExp(process.argv[2]);
const step = async (name, work) => { if (only && !only.test(name)) return; try { await work(); console.log(`PASS: ${name}`); } catch (e) { failed++; console.log(`FAIL: ${name}\n   ${String(e.message).split('\n').slice(0, 14).join('\n   ')}`); await page?.screenshot({ path: `${out}/echec-${failed}.png` }).catch(() => {}); await page?.evaluate(() => document.querySelector('#modal')?.close()).catch(() => {}); } };
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const problems = [], failures = [];
const open = async (options = {}) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'fr-FR', acceptDownloads: true, ...options });
  await context.addInitScript(() => { const s = document.createElement('style'); s.textContent = 'nextjs-portal{display:none}'; document.addEventListener('DOMContentLoaded', () => document.head.append(s)); });
  const tab = await context.newPage(); tab.setDefaultTimeout(20000);
  tab.on('pageerror', (e) => problems.push(`${tab.url()}: ${e.message}`));
  tab.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location().url) && !/status of 40[0139]/.test(m.text())) problems.push(`${tab.url()}: ${m.text().slice(0, 400)}`); });
  tab.on('response', (r) => { if (r.status() === 404 || r.status() >= 500) failures.push(`${r.status()} ${r.url()}`); });
  return tab;
};
const login = async (tab, email = 'admin@example.com') => {
  await tab.goto(`${BASE}/admin`);
  await tab.locator('input[name=email]').fill(email); await tab.locator('input[name=password]').fill(PASS);
  await tab.locator('#login button[type=submit]').click(); await tab.locator('#content h1').waitFor();
};
const go = async (tab, route) => { await tab.evaluate((r) => { location.hash = r; }, route); await tab.locator('#content h1').first().waitFor(); if (route === 'templates') await tab.locator('#content article').first().waitFor(); if (route === 'integrations') await tab.getByRole('heading', { name: 'Modules', exact: true }).waitFor(); await tab.waitForTimeout(150); };
const shot = async (tab, name, fullPage = true) => { await tab.waitForTimeout(900); await tab.screenshot({ path: `${out}/${name}.png`, fullPage }); };
const noOverflow = async (tab, where) => assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= screen.width + 1 && document.documentElement.scrollWidth <= innerWidth + 1 && innerWidth <= outerWidth + 1), `horizontal overflow: ${where}`);
const ROUTES = ['dashboard', 'analytics', 'health', 'agents', 'accounts', 'subscriptions', 'plans', 'billing', 'sites', 'templates', 'integrations', 'support', 'audit', 'settings', 'profile'];
const modal = () => page.locator('#modal');
const saved = async (work) => { const [r] = await Promise.all([page.waitForResponse((x) => /api\/admin\/(mutate|mls)$/.test(x.url()) && x.request().method() === 'POST'), work()]); assert.equal(r.status(), 200, await r.text()); await page.waitForTimeout(700); };
const row = (text) => page.locator('#content tbody tr', { hasText: text });
const submit = (name) => modal().getByRole('button', { name, exact: true }).click();

try {
  page = await open();
  await step('sign in: refusal, then access', async () => {
    await page.goto(`${BASE}/admin`); await page.locator('#login').waitFor(); await shot(page, 'connexion');
    await page.locator('input[name=email]').fill('admin@example.com'); await page.locator('input[name=password]').fill('mauvais');
    await page.locator('#login button[type=submit]').click(); await page.locator('#login-error:not(:empty)').waitFor();
  });
  await login(page);
  const texts = {};
  await step('every page opens, with its real data', async () => {
    for (const route of ROUTES) {
      await go(page, route);
      texts[route] = await page.locator('#content').innerText();
      if (route !== 'dashboard') await shot(page, `page-${route}`); else await shot(page, 'page-dashboard');
      await noOverflow(page, route);
    }
    texts.shell = await page.locator('#admin .sidebar').innerText();
    fs.writeFileSync(`${out}/textes.json`, JSON.stringify(texts, null, 1));
  });
  if (compare) await step('no text of the earlier version has disappeared', async () => {
    const before = JSON.parse(fs.readFileSync(`${compare}/textes.json`, 'utf8')), missing = [];
    const flat = (s) => s.toLowerCase().replace(/\s+/g, ' ');
    for (const route of Object.keys(before)) for (const line of before[route].split(/[\n\t]+| · /).map((x) => flat(x).trim()).filter(Boolean)) if (!flat(texts[route]).includes(line)) missing.push(`${route}: ${line}`);
    fs.writeFileSync(`${out}/textes-absents.json`, JSON.stringify(missing, null, 1));
    // Arrows became icons, small decorative headings are gone, one amount is now written as money.
    const agreed = /→$|^analytics: 1507\.5$|^templates: 0 site\(s\) ·$|^profile: (mon espace|platform admin|identité & auto|sécurité|mes droits)|^shell: haven\.$/;
    assert.deepEqual(missing.filter((line) => !agreed.test(line)), []);
  });
  await step('agent: create, edit, suspend, reactivate, detail', async () => {
    await go(page, 'agents'); await page.getByRole('button', { name: 'Créer un agent' }).click(); await shot(page, 'fenetre-agent', false);
    for (const [name, value] of Object.entries({ name: 'Eva Brun', company: 'Brun Habitat', email: 'eva.brun@example.com', city: 'Nice', slug: 'morgan-estates', password: 'Provisoire1!' })) await modal().locator(`[name=${name}]`).fill(value);
    await submit('Créer le compte'); await page.locator('#modal-error:not(:empty)').waitFor();
    await modal().locator('[name=slug]').fill('brun-habitat'); await saved(() => submit('Créer le compte'));
    assert.equal((await sql("select status from tenants where company='Brun Habitat'"))[0].status, 'Essai');
    await row('Eva Brun').getByRole('button', { name: 'Modifier' }).click(); await modal().locator('[name=city]').fill('Antibes'); await saved(() => submit('Enregistrer'));
    assert.equal((await sql("select city from tenants where company='Brun Habitat'"))[0].city, 'Antibes');
    await row('Eva Brun').getByRole('button', { name: 'Détails' }).click(); await shot(page, 'fenetre-detail-agent', false);
    await modal().getByRole('button', { name: 'Suspendre' }).click(); await shot(page, 'fenetre-confirmation', false); await saved(() => submit('Confirmer'));
    assert.equal((await sql("select status from tenants where company='Brun Habitat'"))[0].status, 'Suspendu');
    await row('Eva Brun').getByRole('button', { name: 'Détails' }).click(); await modal().getByRole('button', { name: 'Réactiver' }).click(); await saved(() => submit('Confirmer'));
    assert.equal((await sql("select status from tenants where company='Brun Habitat'"))[0].status, 'Actif');
    await row('Eva Brun').getByRole('button', { name: 'Détails' }).click(); await modal().getByRole('button', { name: 'Réinitialiser le mot de passe' }).click(); await modal().locator('[name=password]').fill('Provisoire2!'); await saved(() => submit('Réinitialiser'));
  });
  await step('closing a form changes nothing', async () => {
    const before = (await sql('select count(*)::int n from audit_events'))[0].n;
    await go(page, 'agents'); await row('Eva Brun').getByRole('button', { name: 'Modifier' }).click(); await modal().locator('[name=city]').fill('Paris'); await submit('Annuler');
    await row('Eva Brun').getByRole('button', { name: 'Modifier' }).click(); await page.keyboard.press('Escape'); assert.equal(await modal().evaluate((d) => d.open), false);
    assert.equal((await sql('select count(*)::int n from audit_events'))[0].n, before);
  });
  await step('search, filter and reset of a table', async () => {
    await go(page, 'agents'); await page.locator('#table-search').pressSequentially('morgan'); assert.equal(await page.locator('#content tbody tr').count(), 1);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'table-search', 'focus kept while typing');
    await page.locator('#table-search').fill('zzz'); await page.locator('#content').getByText('Aucun résultat').waitFor(); await shot(page, 'etat-vide', false);
    await page.getByRole('button', { name: 'Effacer' }).click(); await page.locator('#table-filter').selectOption('Suspendu'); assert.equal(await page.locator('#content tbody tr').count(), 1);
    await page.getByRole('button', { name: 'Effacer' }).click(); assert.equal(await page.locator('#content tbody tr').count(), 11);
  });
  await step('accounts, rights table', async () => {
    await go(page, 'accounts'); await page.getByRole('button', { name: 'Créer un compte' }).click();
    for (const [name, value] of Object.entries({ name: 'Zoé Blanc', email: 'zoe@example.com', password: 'Provisoire1!' })) await modal().locator(`[name=${name}]`).fill(value);
    await saved(() => submit('Créer le compte')); await row('Zoé Blanc').waitFor();
    await row('Zoé Blanc').getByRole('button', { name: 'Modifier' }).click(); await modal().locator('[name=status]').selectOption('Suspendu'); await saved(() => submit('Enregistrer'));
    assert.equal((await sql("select status from platform_members where name='Zoé Blanc'"))[0].status, 'Suspendu');
    await page.getByRole('button', { name: 'Matrice des droits' }).click(); assert.equal(await modal().locator('tbody tr').count(), 14); await shot(page, 'fenetre-matrice', false); await page.keyboard.press('Escape');
  });
  await step('subscription, price, invoices and recurring revenue', async () => {
    await go(page, 'plans'); await page.locator('#content section', { hasText: 'Premium' }).first().getByRole('button', { name: 'Modifier le tarif' }).click(); await modal().locator('[name=price]').fill('79'); await saved(() => submit('Enregistrer'));
    assert.equal(Number((await sql("select price from plans where name='Premium'"))[0].price), 79);
    await go(page, 'subscriptions'); await row('Petit Immobilier').getByRole('button', { name: 'Gérer' }).click(); await modal().locator('[name=subscription]').selectOption('Actif'); await saved(() => submit('Enregistrer'));
    const mrr = (await sql("select sum(p.price)::float n from tenants t join plans p on p.name=t.plan::text where t.status='Actif' and t.subscription='Actif'"))[0].n;
    await go(page, 'dashboard'); assert.ok((await page.locator('#content .kpi').first().innerText()).includes(`$${mrr.toFixed(2)}`), `MRR ${mrr}`);
    await go(page, 'billing'); await page.getByRole('button', { name: 'Créer une facture' }).click(); await modal().locator('[name=tenant]').selectOption(uuid(4)); assert.equal(await modal().locator('[name=amount]').inputValue(), '79'); await shot(page, 'fenetre-facture', false); await saved(() => submit('Enregistrer'));
    const [{ id }] = await sql('select id from invoices order by issued_at desc, id desc limit 1');
    await row(id).getByRole('button', { name: 'Statut' }).click(); await modal().locator('[name=status]').selectOption('Payée'); await saved(() => submit('Enregistrer')); assert.equal((await sql('select status from invoices where id=$1', [id]))[0].status, 'Payée');
    await row('HV-1046').getByRole('button', { name: 'Détail' }).click(); const [file] = await Promise.all([page.waitForEvent('download'), modal().getByRole('button', { name: 'Télécharger le justificatif CSV' }).click()]); assert.equal(file.suggestedFilename(), 'HV-1046.csv'); await page.keyboard.press('Escape');
  });
  await step('exports', async () => {
    for (const [route, label, name] of [['agents', 'Exporter', 'haven-agents.csv'], ['subscriptions', 'Exporter', 'haven-subscriptions.csv'], ['billing', 'Exporter', 'haven-billing.csv'], ['audit', 'Exporter', 'haven-audit.csv'], ['analytics', 'Exporter', 'haven-analytics.csv'], ['settings', 'Exporter le registre JSON', 'haven-admin-registre.json']]) {
      await go(page, route); const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: label }).click()]); assert.equal(file.suggestedFilename(), name);
      if (name === 'haven-agents.csv') assert.equal(fs.readFileSync(await file.path(), 'utf8').split('\r\n').length, 12, 'every agent is exported');
    }
  });
  await step('sites, domains, connectors, tickets, configuration', async () => {
    await go(page, 'sites'); await row('Wilson Realty').getByRole('button', { name: 'Gérer' }).click(); await modal().locator('[name=siteStatus]').selectOption('Suspendu'); await saved(() => submit('Enregistrer')); assert.equal((await sql('select suspended from sites where tenant_id=$1', [uuid(2)]))[0].suspended, true);
    await row('Morgan Estates').getByRole('button', { name: 'Domaines' }).click(); await modal().getByRole('button', { name: 'Déconnecter' }).click(); await saved(() => submit('Confirmer'));
    await go(page, 'integrations'); await page.getByRole('button', { name: 'Configurer' }).first().click(); await modal().locator('[name=status]').selectOption('En attente'); await saved(() => submit('Enregistrer')); assert.equal((await sql("select count(*)::int n from integrations where status='En attente'"))[0].n, 1);
    await go(page, 'support'); await page.getByRole('button', { name: 'Nouveau ticket' }).click(); await modal().locator('[name=subject]').fill('Export comptable'); await saved(() => submit('Enregistrer'));
    await row('Export comptable').getByRole('button', { name: 'Ouvrir' }).click(); await modal().locator('[name=status]').selectOption('Résolu'); await saved(() => submit('Enregistrer')); assert.equal((await sql("select status from support_tickets where subject='Export comptable'"))[0].status, 'Résolu');
    await go(page, 'settings'); await page.locator('#settings-form [name=trialDays]').fill('21'); await saved(() => page.locator('#settings-form [type=submit]').click()); assert.equal((await sql('select trial_days from platform_settings'))[0].trial_days, 21);
  });
  await step('website models: draft, publish, archive, delete', async () => {
    await go(page, 'templates'); const panel = page.locator('.haven-studio');
    await panel.getByLabel('Nom', { exact: true }).fill('Terrasses'); await panel.getByLabel('Description').fill('Catalogue en ouverture'); await panel.getByLabel('Rendu installé').selectOption('minimal'); await panel.getByLabel('Sections prioritaires, dans l’ordre choisi').selectOption('listings');
    await saved(() => panel.getByRole('button', { name: 'Créer le brouillon' }).click());
    const card = panel.locator('article').filter({ hasText: 'Terrasses' });
    await saved(() => card.getByRole('button', { name: 'Publier v1' }).click()); await card.getByText('Publié').first().waitFor();
    await saved(() => card.getByRole('button', { name: 'Archiver v1' }).click()); await card.getByText('Archivé').first().waitFor();
    page.once('dialog', (d) => d.accept());
    await saved(async () => { await card.getByRole('button', { name: 'Supprimer le modèle' }).click(); const own = page.locator('dialog[open]').getByRole('button', { name: 'Supprimer', exact: true }); if (await own.count()) await own.click(); });
    assert.equal(await card.count(), 0);
  });
  await step('MLS modules keep their switches', async () => {
    await go(page, 'integrations'); const panel = page.locator('#mls-providers');
    assert.deepEqual([...new Set((await sql('select mode from feature_flags')).map((f) => f.mode))], ['off'], 'opening the page changes nothing');
    await saved(() => panel.getByLabel('HAVEN MLS Connect', { exact: true }).selectOption('on')); await saved(() => panel.getByLabel('HAVEN MLS Connect', { exact: true }).selectOption('off'));
    await panel.getByRole('button', { name: 'Ajouter un MLS' }).click(); await panel.getByLabel('Nom', { exact: true }).fill('Essai'); await shot(page, 'mls-formulaire'); await panel.getByRole('button', { name: 'Annuler' }).click();
  });
  await step('global search and alerts', async () => {
    await go(page, 'dashboard'); await page.keyboard.press('Control+k'); await page.keyboard.type('wils'); await modal().getByRole('button', { name: /Sarah Wilson/ }).waitFor(); await shot(page, 'recherche', false);
    await modal().getByRole('button', { name: /Sarah Wilson/ }).click(); await modal().getByRole('heading', { name: /Wilson Realty/ }).waitFor(); await page.keyboard.press('Escape');
    await page.locator('[data-act=notifications]').click(); await modal().getByText('2 facture(s) impayée(s)').waitFor(); await shot(page, 'alertes', false); await modal().getByRole('button', { name: 'Voir' }).first().click(); await page.waitForFunction(() => location.hash === '#billing');
  });
  await step('own password: mismatch refused', async () => {
    await go(page, 'profile'); await page.getByRole('button', { name: 'Modifier mon mot de passe' }).click();
    await modal().locator('[name=current]').fill(PASS); await modal().locator('[name=password]').fill('Nouveau12!'); await modal().locator('[name=confirm]').fill('Autre1234!'); await submit('Modifier le mot de passe'); await modal().getByText('ne correspondent pas').waitFor(); await submit('Annuler');
  });
  await step('dark theme on every page, kept after a reload', async () => {
    await page.locator('[data-act=theme]').click(); await page.reload(); await page.locator('#content h1').first().waitFor();
    assert.ok(await page.evaluate(() => document.body.classList.contains('dark')));
    for (const route of ROUTES) { await go(page, route); await shot(page, `sombre-${route}`); }
    await page.locator('[data-act=theme]').click();
  });
  await step('tables fit without sideways scrolling, 1440 and 1280', async () => {
    const wide = [];
    for (const width of [1440, 1280]) { await page.setViewportSize({ width, height: 1000 }); for (const route of ['health', 'agents', 'accounts', 'subscriptions', 'billing', 'sites', 'support', 'audit']) { await go(page, route); const [a, b] = await page.locator('.admin-table').first().evaluate((e) => [e.scrollWidth, e.clientWidth]); if (a > b + 1) wide.push(`${width} ${route} ${a}/${b}`); } await go(page, "sites"); await shot(page, `largeur-${width}-sites`); }
    await page.setViewportSize({ width: 1440, height: 1000 }); assert.deepEqual(wide, []);
  });
  await step('contrast of every text, light and dark (WCAG AA)', async () => {
    const weak = [];
    for (const theme of ['clair', 'sombre']) {
      for (const route of ROUTES) {
        await go(page, route); await page.waitForTimeout(700);
        weak.push(...(await page.evaluate(() => {
          const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
          const rgba = (c) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); const d = canvas.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
          const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
          const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
          const out = [];
          for (const e of document.querySelectorAll('.ha *')) {
            if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || e.closest(':disabled, .a-model-art, .side-promo, option, .skip-link, dialog:not([open]), noscript')) continue;
            const layers = []; let image = false;
            for (let n = e; n; n = n.parentElement) { const s = getComputedStyle(n); if (s.backgroundImage !== 'none' && !n.matches('select')) image = true; const c = rgba(s.backgroundColor); if (c[3]) layers.push(c); if (c[3] === 1) break; }
            if (image) continue;
            if (e.closest('.nav a.active') && !e.matches('.count')) layers.unshift(rgba(getComputedStyle(document.querySelector('.nav-marker')).backgroundColor));
            const back = layers.reverse().reduce((b, c) => over(c, b), [255, 255, 255, 1]), s = getComputedStyle(e), ink = over(rgba(s.color), back);
            const [x, y] = [lum(ink), lum(back)], ratio = (Math.max(x, y) + .05) / (Math.min(x, y) + .05), size = parseFloat(s.fontSize), large = size >= 24 || (size >= 18.6 && +s.fontWeight >= 700);
            if (ratio < (large ? 3 : 4.5)) out.push(`${e.className || e.tagName} "${e.textContent.trim().slice(0, 24)}" ${ratio.toFixed(2)}`);
          }
          return [...new Set(out)];
        })).map((x) => `${theme} ${route}: ${x}`));
      }
      await page.locator('[data-act=theme]').click();
    }
    assert.deepEqual(weak, []);
  });
  await step('keyboard: skip link, arrows in the search, drawer', async () => {
    await go(page, 'dashboard'); await page.locator('.skip-link').focus(); await page.keyboard.press('Enter'); assert.equal(await page.evaluate(() => document.activeElement.id), 'content'); assert.equal(await page.evaluate(() => location.hash), '#dashboard');
    await page.keyboard.press('Control+k'); await page.keyboard.type('factu'); await page.keyboard.press('ArrowDown'); assert.match(await page.evaluate(() => document.activeElement.textContent), /Facturation/); await page.keyboard.press('Enter'); await page.waitForFunction(() => location.hash === '#billing');
    await go(page, 'agents'); await page.getByRole('button', { name: 'Détails' }).first().click(); await modal().getByRole('button', { name: 'Suspendre' }).click(); assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Fermer', 'a confirmation never starts on its action'); await page.keyboard.press('Escape');
  });
  await step('long lists: pages, search over every row', async () => {
    for (let n = 0; n < 45; n++) await sql("insert into tenants(id,name,company,email,created_at) values ($1,$2,$3,$4,now())", [uuid(300 + n), `Client ${n}`, `Agence numéro ${n}`, `client${n}@example.com`]);
    await go(page, 'dashboard'); await page.getByRole('button', { name: 'Actualiser' }).click(); await page.getByText('Données actualisées.').waitFor(); await go(page, 'agents');
    const seen = new Set(); const rows = page.locator('#content tbody tr'); assert.equal(await rows.count(), 25);
    for (let n = 1; ; n++) { for (const text of await rows.allInnerTexts()) seen.add(text); if (n === 1) await shot(page, 'pagination'); const next = page.getByRole('button', { name: 'Page suivante' }); if (!(await next.count())) break; await next.click(); }
    assert.equal(seen.size, 56); await page.locator('#table-search').fill('numéro 44'); assert.equal(await rows.count(), 1);
    await sql("delete from tenants where company like 'Agence numéro%'");
  });
  await step('collapsed menu', async () => {
    await go(page, 'dashboard'); await page.locator('[data-act=menu]').click(); await shot(page, 'menu-reduit', false); assert.ok((await page.locator('.sidebar').boundingBox()).width < 100); await page.locator('[data-act=menu]').click();
  });
  await step('rights: finance and analyst see only their modules', async () => {
    const other = await open(); await login(other, 'finance@example.com'); assert.equal(await other.locator('.sidebar .nav a').count(), 7);
    await go(other, 'agents'); assert.equal(await other.getByRole('button', { name: 'Créer un agent' }).count(), 0); await go(other, 'settings'); await other.getByRole('heading', { name: 'Vue d’ensemble' }).waitFor(); await other.context().close();
    const third = await open(); await login(third, 'analyste@example.com'); assert.equal(await third.locator('.sidebar .nav a').count(), 2); await shot(third, 'role-analyste'); await third.context().close();
  });
  await step('phone and tablet: every page', async () => {
    const phone = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, screen: { width: 390, height: 844 } }); await login(phone);
    for (const route of ROUTES) { await go(phone, route); await noOverflow(phone, `390 ${route}`); await shot(phone, `mobile-${route}`); }
    await phone.locator('[data-act=menu]').click(); await shot(phone, 'mobile-menu', false); await phone.locator('.sidebar a[href="#agents"]').click(); await phone.waitForFunction(() => !document.body.classList.contains('mobile-open'));
    await phone.context().close();
    const tablet = await open({ viewport: { width: 900, height: 1100 }, reducedMotion: 'reduce' }); await login(tablet);
    for (const route of ROUTES) { await go(tablet, route); await noOverflow(tablet, `900 ${route}`); } await go(tablet, 'dashboard'); await shot(tablet, 'tablette-dashboard'); await tablet.context().close();
  });
  await step('sign out', async () => {
    await page.locator('.sidebar [data-act=logout]').click(); await submit('Confirmer'); await page.locator('#login').waitFor();
    assert.equal(await page.evaluate(() => fetch('/api/admin/registry').then((r) => r.status)), 401);
  });
  await step('no browser error, no failed request', async () => { assert.deepEqual([...new Set(problems)], []); assert.deepEqual([...new Set(failures)].filter((f) => !/favicon|\.map$/.test(f)), []); });
} catch (e) { failed++; console.log('FAIL: run stopped\n', e); await page?.screenshot({ path: `${out}/echec-arret.png` }).catch(() => {}); } finally {
  fs.writeFileSync(`${out}/server.log`, log);
  await browser.close(); server.kill(); proxy.closeAllConnections(); proxy.close(); await api.stop();
}
console.log(failed ? `${failed} échec(s)` : 'OK');
process.exit(failed ? 1 : 0);
