// Agent CRM in a real browser, against the local fake Supabase (never production).
//   node tests/crm-ui.mjs          run the checks, screenshots in test-results/crm-ui
//   node tests/crm-ui.mjs website  run only the steps whose name matches
//   node tests/crm-ui.mjs serve    keep the demo server open on http://127.0.0.1:39876
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';
import { PUBLIC_KEY, SECRET_KEY, startFakeSupabase } from './fake-supabase.mjs';

const API = 'http://127.0.0.1:39882', BASE = 'http://127.0.0.1:39876';
const out = 'test-results/crm-ui';
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });

const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
const api = await startFakeSupabase(39882);
const sql = async (text, params) => (await api.db.query(text, params)).rows;
await api.addUser('33333333-3333-4333-8333-333333333333', 'claire@example.com', 'Motdepasse1!');
await api.addUser('44444444-4444-4444-8444-444444444444', 'vide@example.com', 'Motdepasse1!');
await api.addUser('55555555-5555-4555-8555-555555555555', 'equipe@example.com', 'Motdepasse1!');
await sql("insert into tenants(id,name,company) values ($1,'Claire Martin','Agence des Quais'),($2,'Hugo Petit','Agence Vide')", [A, B]);
await sql("insert into sites(tenant_id,slug) values ($1,'claire-martin'),($2,'hugo-petit') on conflict do nothing", [A, B]);
await sql("insert into tenant_members values ($1,'33333333-3333-4333-8333-333333333333','owner'),($2,'44444444-4444-4444-8444-444444444444','owner')", [A, B]);
await sql("insert into agent_profiles(user_id,city,currency,country) values ('33333333-3333-4333-8333-333333333333','Bordeaux','EUR','France') on conflict (user_id) do update set city=excluded.city");
const day = (n) => { const d = new Date(Date.now() + n * 864e5); return d.toISOString(); };
const month = (n) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() - n, 2, 12).toISOString(); };
const homes = [['12 quai des Chartrons', 'Bordeaux', 'Actif', 615000], ['4 allée des Pins', 'Arcachon', 'Actif', 890000], ['27 rue Fondaudège', 'Bordeaux', 'Sous contrat', 428000], ['8 cours de Verdun', 'Libourne', 'Vendu', 372000]];
for (const [i, [address, city, status, price]] of homes.entries()) await sql("insert into properties(tenant_id,id,address,city,type,transaction,status,price,surface,bedrooms,published) values ($1,$2,$3,$4,'Maison','Vente',$5,$6,140,4,$7)", [A, `bien-${i + 1}`, address, city, status, price, status === 'Actif']);
const names = ['Nadia Roche', 'Paul Garnier', 'Inès Lambert', 'Marc Olivier', 'Julie Caron', 'Samuel Petit', 'Léa Fontaine', 'Karim Benali', 'Anne Weber', 'Tom Renard', 'Sarah Colin', 'Luc Moreau', 'Eva Brun', 'Noé Blanc'];
const ages = [0, 0, 0, 1, 1, 2, 2, 2, 3, 4, 5, 7, 8, null];
const stages = ['Nouveau', 'Nouveau', 'Contacté', 'Visite', 'Qualifié', 'Négociation', 'Nouveau'];
const lead = {};
for (const [i, name] of names.entries()) [lead[i]] = await sql('insert into leads(tenant_id,name,email,phone,stage,temperature,budget,score,details) values ($1,$2,$3,$4,$5,$6,450000,60,$7) returning id', [A, name, `contact${i}@example.com`, '06 12 34 56 78', stages[i % 7], ['Chaud', 'Tiède', 'Froid'][i % 3], JSON.stringify(ages[i] === null ? {} : { created_at: month(ages[i]) })]);
for (const [title, due, priority, i] of [['Rappeler Nadia pour le compromis', -2, 'Haute', 0], ['Envoyer l’estimation du quai des Chartrons', 0, 'Moyenne', 1], ['Préparer le dossier de visite', 0, 'Basse', 3]]) await sql('insert into tasks(tenant_id,title,due,priority,lead_id) values ($1,$2,$3,$4,$5)', [A, title, day(due).slice(0, 10), priority, lead[i].id]);
for (const [title, at, type, i] of [['Visite du quai des Chartrons', 1, 'Visite', 0], ['Signature chez le notaire', 4, 'Réunion', 2]]) await sql('insert into appointments(tenant_id,title,starts_at,type,lead_id) values ($1,$2,$3,$4,$5)', [A, title, day(at), type, lead[i].id]);
for (const [kind, message, age, i, home] of [['Visite', 'Bonjour, serait-il possible de visiter la maison samedi matin avec mes parents ?', 0, 0, 'bien-1'], ['Vente / estimation', 'Je souhaite faire estimer mon appartement.', 1, 1, null], ['Contact', 'Merci de me rappeler.', 3, 2, 'bien-2']]) await sql('insert into inquiries(tenant_id,lead_id,property_id,kind,message,created_at) values ($1,$2,$3,$4,$5,$6)', [A, lead[i].id, home, kind, message, day(-age)]);

const sharp = (await import('sharp')).default;
const picture = (color) => sharp({ create: { width: 1200, height: 800, channels: 3, background: color } }).jpeg().toBuffer();
for (const [n, color] of ['#c9a27a', '#7d9a84', '#9db3bf', '#d9c9a8'].entries()) api.files.set(`haven-media/${A}/properties/bien-1/${n}.jpg`, { bytes: await picture(color), mime: 'image/jpeg', id: `photo-${n}`, created: '2026-12-01' });
await sql("update leads set details = details || '{\"notes\":[{\"text\":\"Cherche une maison avec jardin.\",\"date\":\"2026-12-20\"}]}' where name = 'Nadia Roche'");
fs.writeFileSync(`${out}/photo.jpg`, await picture('#b5654a'));

await api.db.exec("update template_versions set status='published' where template_id like 'micropage-%'");

const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: API, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLIC_KEY, SUPABASE_SECRET_KEY: SECRET_KEY, ANTHROPIC_API_KEY: 'test-only' };
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', '39876'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; server.stdout.on('data', (d) => { log += d; }); server.stderr.on('data', (d) => { log += d; });
for (let i = 0; i < 90; i++) { try { await fetch(`${BASE}/auth/login`); break; } catch { await new Promise((r) => setTimeout(r, 1000)); } }

if (process.argv[2] === 'serve') { console.log(`Ouvrez ${BASE}/auth/login — claire@example.com / Motdepasse1! (vide@example.com : compte vide)`); await new Promise(() => {}); }

let failed = 0;
const only = process.argv[2] && new RegExp(process.argv[2]);
const step = async (name, work) => { if (only && !only.test(name)) return; try { await work(); console.log(`PASS: ${name}`); } catch (e) { failed++; console.log(`FAIL: ${name}\n   ${String(e.message).split('\n').slice(0, 14).join('\n   ')}`); } };
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const problems = [];
const login = async (email, options = {}) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'fr-FR', ...options });
  await context.addInitScript(() => { const s = document.createElement('style'); s.textContent = 'nextjs-portal{display:none}'; document.addEventListener('DOMContentLoaded', () => document.head.append(s)); });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', (e) => problems.push(`${page.url()}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) problems.push(`${page.url()}: ${m.text().slice(0, 4000)}`); });
  await page.goto(`${BASE}/auth/login`);
  await page.locator('input[name=email]').fill(email);
  await page.locator('input[name=password]').fill('Motdepasse1!');
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(/account/);
  await page.goto(BASE);
  await page.locator('.hv .kpi .value').first().waitFor();
  return page;
};
const shot = async (page, name, fullPage = true) => { await page.waitForTimeout(1500); await page.screenshot({ path: `${out}/${name}.png`, fullPage }); };
const noOverflow = async (page) => assert.deepEqual(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth ? [] : [...document.querySelectorAll('#content *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }).slice(0, 8).map((e) => `${e.tagName}.${e.className} ${Math.round(e.getBoundingClientRect().right)}/${innerWidth}`).concat(location.pathname)), [], 'horizontal overflow');

try {
  const page = await login('claire@example.com');
  await step('dashboard shows the real figures', async () => {
    assert.equal((await page.locator('.sidebar').boundingBox()).width, 256);
    await shot(page, 'dashboard-clair-ecran', false);
    await shot(page, 'dashboard-clair');
    const kpis = await page.locator('.kpi').allInnerTexts();
    assert.match(kpis[0], /2/); assert.match(kpis[1], /1/);
    assert.match(await page.locator('.dash-main .figure').innerText(), /11/);
    assert.match(await page.locator('.chart-note').innerText(), /1 lead/);
    await noOverflow(page);
    assert.equal((await page.locator('.sidebar').boundingBox()).width, 256);
  });
  await step('dashboard buttons open the creation forms', async () => {
    await page.getByRole('link', { name: 'Ajouter un bien' }).click(); await page.waitForURL(/properties\/new/); await page.goto(BASE);
    await page.getByRole('link', { name: 'Nouveau lead' }).click(); await page.waitForURL(/leads\/new/); await page.goto(BASE);
  });
  await step('period switch', async () => {
    await page.getByRole('button', { name: '3 mois' }).click();
    await page.waitForTimeout(900);
    assert.match(await page.locator('.dash-main .figure').innerText(), /8/);
    await page.getByRole('button', { name: '6 mois' }).click();
  });
  await step('chart tooltip', async () => {
    await page.locator('.trend-chart svg').hover();
    await page.locator('.chart-tip').waitFor();
    await page.locator('.dash-main').screenshot({ path: `${out}/graphique-survol.png` });
  });
  await step('bell lists overdue tasks and new inquiries', async () => {
    await page.getByRole('button', { name: /Notifications, 4/ }).click();
    await page.getByText('Rappeler Nadia').last().waitFor();
    await shot(page, 'notifications', false);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.hv-panel').count(), 0);
  });
  await step('search with the keyboard', async () => {
    await page.keyboard.press('Control+k');
    await page.keyboard.type('char');
    await page.getByRole('option', { name: /quai des Chartrons/ }).waitFor();
    await shot(page, 'recherche', false);
    await page.keyboard.press('Enter');
    await page.waitForURL(/properties\/bien-1/);
    await page.goBack();
    await page.locator('.kpi').first().waitFor();
  });
  await step('ticking a task saves it', async () => {
    await page.getByRole('checkbox', { name: /Rappeler Nadia/ }).check();
    await page.getByRole('checkbox', { name: /Rappeler Nadia/ }).waitFor({ state: 'detached' });
    assert.equal((await sql("select done from tasks where title like 'Rappeler%'"))[0].done, true);
  });
  await step('dark theme, kept after a reload', async () => {
    await page.getByRole('switch', { name: 'Mode sombre' }).click();
    await page.reload(); await page.locator('.kpi .value').first().waitFor();
    assert.ok(await page.evaluate(() => document.body.classList.contains('dark')));
    await shot(page, 'dashboard-sombre');
    await page.getByRole('switch', { name: 'Mode sombre' }).click();
  });
  await step('collapsed menu', async () => {
    await page.getByRole('button', { name: 'Rétracter ou ouvrir le menu' }).click();
    await shot(page, 'menu-reduit', false);
    await page.getByRole('button', { name: 'Rétracter ou ouvrir le menu' }).click();
  });
  await step('every page of the menu opens, marker on the right item', async () => {
    for (const path of ['/properties', '/leads', '/pipeline', '/appointments', '/tasks', '/inquiries', '/analytics', '/assistant', '/website', '/profile', '/account']) {
      await page.locator(`.nav a[href="${path}"]`).click();
      await page.waitForURL(`${BASE}${path}`);
      await page.locator(`.nav a.active[href="${path}"]`).waitFor();
      await page.waitForTimeout(700);
      const [a, b] = await Promise.all([page.locator('.nav a.active').boundingBox(), page.locator('.nav-marker').boundingBox()]);
      assert.ok(Math.abs(a.y - b.y) < 1.5, `${path}: marker ${b.y} vs ${a.y}`);
      await page.screenshot({ path: `${out}/page${path.replace('/', '-')}.png` });
    }
  });
  await step('properties: filter, reset, cards, detail', async () => {
    await page.goto(`${BASE}/properties`); await shot(page, 'biens-liste'); await noOverflow(page);
    assert.equal(await page.locator('.sidebar').evaluate((e) => e.offsetWidth), 256, 'sidebar width');
    await page.getByLabel('Ville').selectOption('Bordeaux'); await page.waitForURL(/city=Bordeaux/);
    await page.locator('.rows tbody tr').nth(2).waitFor({ state: 'detached' });
    assert.equal(await page.locator('.rows tbody tr').count(), 2);
    await page.getByRole('link', { name: 'Effacer' }).click(); await page.locator('.rows tbody tr').nth(3).waitFor();
    assert.equal(await page.getByLabel('Ville').inputValue(), '');
    await page.getByRole('link', { name: 'Cartes' }).click(); await page.locator('.property-card').first().waitFor(); await shot(page, 'biens-cartes');
    await page.locator('.property-card', { hasText: 'Chartrons' }).click(); await page.waitForURL(/bien-1$/); await shot(page, 'bien-detail');
  });
  await step('gallery pop-up: arrows, Escape, focus back', async () => {
    await page.getByRole('button', { name: 'Voir la galerie' }).click(); await page.getByRole('button', { name: 'Suivant' }).click();
    await page.keyboard.press('ArrowRight'); await page.getByText('3 / 4').waitFor(); await shot(page, 'bien-galerie', false);
    await page.keyboard.press('Escape'); assert.equal(await page.locator('dialog.modal').count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Voir la galerie');
  });
  await step('property status saves itself, publication, visit pop-up', async () => {
    await page.getByLabel('Statut commercial').selectOption('Sous contrat'); await page.getByText('Enregistré', { exact: true }).waitFor();
    assert.equal((await sql("select status from properties where id='bien-1'"))[0].status, 'Sous contrat');
    await page.getByRole('button', { name: 'Dépublier' }).click(); await page.getByRole('button', { name: 'Publier', exact: true }).waitFor();
    assert.equal((await sql("select published from properties where id='bien-1'"))[0].published, false);
    await page.getByRole('button', { name: 'Planifier une visite' }).click(); await shot(page, 'visite-popup', false);
    await page.locator('dialog.modal').getByRole('button', { name: 'Enregistrer' }).click(); await page.locator('dialog.modal').waitFor({ state: 'detached' });
    assert.equal((await sql("select count(*)::int n from appointments where title like 'Visite · 12 quai%'"))[0].n, 1);
  });
  await step('edit a property: photo added then deleted, monthly rent accepted', async () => {
    await page.goto(`${BASE}/properties/bien-1/edit`); await shot(page, 'bien-modifier');
    await page.locator('input[type=file]').setInputFiles(`${out}/photo.jpg`); await page.getByText('photo.jpg').waitFor();
    await page.getByRole('button', { name: 'Ajouter la photo' }).click(); await page.locator('.photo-tile').nth(4).waitFor();
    await page.locator('.photo-tile').last().getByRole('button').click(); await shot(page, 'confirmation', false);
    await page.getByRole('button', { name: 'Supprimer la photo' }).click(); await page.locator('.photo-tile').nth(4).waitFor({ state: 'detached' });
    await page.getByLabel(/^Prix/).fill('1180'); await page.getByRole('button', { name: 'Enregistrer les modifications' }).click();
    await page.waitForURL((u) => !u.pathname.endsWith('/edit')); assert.equal(Number((await sql("select price from properties where id='bien-1'"))[0].price), 1180);
  });
  await step('create then delete a property', async () => {
    await page.goto(`${BASE}/properties/new`); await shot(page, 'bien-nouveau');
    await page.getByLabel('Adresse *').fill('1 rue Test'); await page.getByLabel('Ville *').fill('Bègles'); await page.getByLabel(/^Prix/).fill('250000');
    await page.getByRole('button', { name: 'Créer la propriété' }).click(); await page.locator('.form-msg.ok, .rows').first().waitFor();
    const [{ id }] = await sql("select id from properties where address='1 rue Test'");
    await page.goto(`${BASE}/properties/${id}`); await page.getByRole('button', { name: 'Supprimer la propriété' }).click();
    await page.getByRole('button', { name: 'Annuler' }).click(); assert.equal((await sql('select 1 from properties where id=$1', [id])).length, 1);
    await page.getByRole('button', { name: 'Supprimer la propriété' }).click(); await page.getByRole('button', { name: 'Supprimer le bien' }).click();
    await page.waitForURL(/properties$/); assert.equal((await sql('select 1 from properties where id=$1', [id])).length, 0);
  });
  await step('leads: filter by card, search, new lead', async () => {
    await page.goto(`${BASE}/leads`); await shot(page, 'leads-liste'); await noOverflow(page);
    assert.ok(await page.evaluate(() => { const w = document.querySelector('.table-wrap'); return w.scrollWidth <= w.clientWidth; }), 'table scrolls sideways');
    await page.locator('.stat-card').first().click(); await page.locator('.stat-card.current').waitFor(); await page.getByText('5 prospect(s)').waitFor();
    await page.goto(`${BASE}/leads`); await page.getByLabel('Rechercher un prospect').fill('zzz'); await page.keyboard.press('Enter');
    await page.getByText('Aucun prospect trouvé').waitFor(); await shot(page, 'leads-aucun', false);
    await page.locator('.empty').getByRole('link', { name: 'Effacer les filtres' }).click(); await page.locator('.rows tbody tr').nth(13).waitFor();
    await page.getByRole('button', { name: 'Nouveau lead' }).click(); await page.getByLabel('Nom complet *').fill('Zoé Test'); await page.getByLabel('Email *').fill('zoe@example.com');
    await shot(page, 'lead-popup', false); await page.getByRole('button', { name: 'Créer le prospect' }).click(); await page.getByText('15 prospect(s)').waitFor();
  });
  await step('lead page: note, call, stage, deletion', async () => {
    await page.goto(`${BASE}/leads/${lead[0].id}`); await shot(page, 'lead-detail');
    await page.getByRole('button', { name: 'Journaliser un appel' }).click(); await page.getByLabel('Compte rendu').fill('Rappel prévu lundi.'); await page.getByRole('button', { name: 'Enregistrer l’appel' }).click();
    await page.locator('dialog.modal').waitFor({ state: 'detached' }); await page.locator('.timeline').getByText(/appel/i).first().waitFor();
    await page.getByLabel('Étape de Nadia Roche').selectOption('Qualifié'); await page.getByText('Enregistré', { exact: true }).waitFor();
    assert.equal((await sql('select stage from leads where id=$1', [lead[0].id]))[0].stage, 'Qualifié');
    await page.goto(`${BASE}/leads/${lead[13].id}`); await page.getByRole('button', { name: 'Supprimer le prospect' }).click(); await page.locator('dialog.modal').getByRole('button', { name: 'Supprimer le prospect' }).click();
    await page.waitForURL(/leads$/); assert.equal((await sql('select 1 from leads where id=$1', [lead[13].id])).length, 0);
    await page.goto(`${BASE}/leads/${lead[1].id}/edit`); await shot(page, 'lead-modifier');
  });
  await step('pipeline values cover open deals only', async () => {
    await sql("insert into leads(tenant_id,name,email,phone,stage,budget) values ($1,'Gagné test','g@example.com','1','Gagné',9000000),($1,'Perdu test','p@example.com','2','Perdu',7000000)", [A]);
    const [{ open }] = await sql("select sum(budget)::int as open from leads where tenant_id=$1 and stage not in ('Gagné','Perdu')", [A]);
    await page.goto(`${BASE}/pipeline`); const figure = async (label) => Number((await page.locator('.stat-card', { hasText: label }).locator('.value').innerText()).replace(/\D/g, ''));
    assert.equal(await figure('Valeur brute'), open); assert.ok(await figure('Valeur pondérée') <= open);
    await sql("delete from leads where name in ('Gagné test','Perdu test')");
  });
  await step('pipeline: selector, drag and drop, refused move', async () => {
    await page.goto(`${BASE}/pipeline`); await shot(page, 'pipeline');
    const col = (s) => page.locator(`[data-drop-stage="${s}"]`);
    await page.getByLabel('Déplacer Paul Garnier').selectOption('Contacté'); await col('Contacté').getByText('Paul Garnier').waitFor(); await page.getByText('étape « Contacté » enregistrée').waitFor();
    assert.equal((await sql('select stage from leads where id=$1', [lead[1].id]))[0].stage, 'Contacté');
    await page.locator('.kan-card', { hasText: 'Paul Garnier' }).dragTo(col('Qualifié'), { targetPosition: { x: 120, y: 120 } }); await page.getByText('étape « Qualifié » enregistrée').waitFor(); await shot(page, 'pipeline-deplace', false);
    assert.equal((await sql('select stage from leads where id=$1', [lead[1].id]))[0].stage, 'Qualifié');
    await sql("create function no_move() returns trigger language plpgsql as 'begin return null; end'"); await sql('create trigger no_move before update on leads for each row execute function no_move()');
    await page.getByLabel('Déplacer Paul Garnier').selectOption('Visite'); await page.getByText('déplacement refusé').waitFor(); await col('Qualifié').getByText('Paul Garnier').waitFor();
    await sql('drop trigger no_move on leads');
  });
  await step('calendar: months, new event from a day, done, deletion', async () => {
    await page.goto(`${BASE}/appointments`); await shot(page, 'calendrier'); await noOverflow(page);
    const title = await page.locator('.cal-bar h2').textContent();
    await page.getByRole('link', { name: 'Mois suivant' }).click(); await page.waitForFunction((t) => document.querySelector('.cal-bar h2').textContent !== t, title);
    await page.getByRole('link', { name: 'Aujourd’hui' }).click(); await page.waitForFunction((t) => document.querySelector('.cal-bar h2').textContent === t, title);
    await page.locator('.cal-day:not(.out) .cal-add').nth(9).click(); assert.match(await page.locator('dialog.modal input[type=date]').inputValue(), /-10$/);
    await page.getByLabel('Titre *').fill('Appel test'); await page.locator('#sv-type').selectOption('Appel'); await page.getByLabel('Heure *').fill('23:30');
    await page.locator('dialog.modal').getByRole('button', { name: 'Enregistrer' }).click(); await page.locator('.event', { hasText: 'Appel test' }).waitFor();
    assert.match(await page.locator('.event', { hasText: 'Appel test' }).textContent(), /23:30/);
    await page.locator('.event', { hasText: 'Appel test' }).click(); await page.waitForURL(/edit$/); await page.getByRole('button', { name: 'Marquer comme effectué' }).click(); await page.getByRole('button', { name: 'Marquer à faire' }).waitFor(); await shot(page, 'rdv-modifier');
    await page.getByRole('button', { name: 'Supprimer le rendez-vous' }).click(); await page.locator('dialog.modal').getByRole('button', { name: 'Supprimer' }).click(); await page.waitForURL(/appointments$/);
    assert.equal((await sql("select 1 from appointments where title='Appel test'")).length, 0);
  });
  await step('calendar follows the time zone of the browser', async () => {
    const [{ starts_at: at, id }] = await sql("select id, starts_at from appointments where title like 'Signature%'");
    const far = await (await browser.newContext({ timezoneId: 'Pacific/Auckland', storageState: await page.context().storageState(), viewport: { width: 1440, height: 1000 } })).newPage();
    await far.goto(`${BASE}/appointments`); await far.waitForTimeout(800);
    const want = new Date(at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Pacific/Auckland' });
    assert.match(await far.locator(`.agenda a[href*="${id}"], .event[href*="${id}"]`).first().textContent(), new RegExp(want)); await far.context().close();
  });
  await step('tasks: filters, new, tick, edit keeps it done, deletion', async () => {
    await page.goto(`${BASE}/tasks`); await shot(page, 'taches'); await noOverflow(page);
    await page.getByRole('link', { name: 'Nouvelle tâche' }).click(); await page.waitForURL(/new$/); await page.getByLabel('Titre *').fill('Tâche test'); await shot(page, 'tache-nouvelle'); await page.getByRole('button', { name: 'Créer la tâche' }).click(); await page.locator('.form-msg.ok').waitFor();
    await page.goto(`${BASE}/tasks`); await page.getByLabel('Échéance').selectOption('none'); await page.waitForURL(/due=none/); await page.getByText('1 tâche(s)').waitFor();
    await page.getByLabel('Terminer Tâche test').click(); await page.locator('.badge', { hasText: 'Terminée' }).waitFor(); assert.ok(await page.getByLabel('Terminer Tâche test').isChecked());
    await page.getByRole('link', { name: 'Modifier Tâche test' }).click(); await page.waitForURL(/edit$/); await page.getByLabel('Titre *').fill('Tâche test 2'); await page.getByRole('button', { name: 'Enregistrer' }).click(); await page.waitForURL(/tasks$/);
    assert.equal((await sql("select done from tasks where title='Tâche test 2'"))[0].done, true);
    await page.getByRole('button', { name: 'Supprimer Tâche test 2' }).click(); await page.getByRole('button', { name: 'Supprimer la tâche' }).click(); await page.getByText('Tâche test 2').first().waitFor({ state: 'detached' });
    assert.equal((await sql("select 1 from tasks where title='Tâche test 2'")).length, 0);
  });
  await step('analytics: real figures, period, no lost lead in the funnel', async () => {
    await page.goto(`${BASE}/analytics`); await shot(page, 'analytics'); await noOverflow(page);
    await page.getByRole('link', { name: '3 mois' }).click(); await page.waitForURL(/period=3/); await page.locator('.bars li').nth(3).waitFor({ state: 'detached' });
    const [{ won, lost }] = await sql("select count(*) filter (where stage='Gagné')::int won, count(*) filter (where stage='Perdu')::int lost from leads where tenant_id=$1", [A]);
    await sql("update leads set stage='Perdu' where id=$1", [lead[12].id]); await page.goto(`${BASE}/analytics`);
    const line = (name) => page.locator('.rank-bars li', { hasText: name }).locator('.rank-value strong').textContent();
    assert.equal(Number(await line('Gagné')), won); assert.equal(Number(await line('Perdus')), lost + 1);
  });
  await step('inquiries: status, filter, new, deletion', async () => {
    await page.goto(`${BASE}/inquiries`); await shot(page, 'demandes'); await noOverflow(page);
    await page.getByLabel('Statut de la demande de Paul Garnier').selectOption('Traitée'); await page.getByText('Enregistré', { exact: true }).waitFor();
    assert.equal((await sql("select status from inquiries where lead_id=$1", [lead[1].id]))[0].status, 'Traitée');
    await page.locator('.stat-card', { hasText: 'Traitées' }).click(); await page.waitForURL(/status=/); await page.getByText('1 demande(s) · filtré').waitFor();
    await page.goto(`${BASE}/inquiries?lead=${lead[4].id}`); await page.locator('dialog.modal').waitFor(); assert.equal(await page.getByLabel('Lead *').inputValue(), lead[4].id);
    await page.locator('#if-message').fill('Demande test'); await shot(page, 'demande-popup', false); await page.getByRole('button', { name: 'Créer la demande' }).click(); await page.locator('dialog.modal').waitFor({ state: 'detached' });
    await page.locator('.rows').getByText('Demande test').waitFor();
    await page.getByRole('button', { name: 'Supprimer la demande de Julie Caron' }).click(); await page.locator('dialog.modal').getByRole('button', { name: 'Supprimer la demande' }).click(); await page.locator('.rows').getByText('Demande test').waitFor({ state: 'detached' });
  });
  await step('assistant: direct answer, proposal confirmed, conversation cleared', async () => {
    await page.goto(`${BASE}/assistant`); await shot(page, 'assistant'); await noOverflow(page);
    const ask = async (text) => { await page.getByLabel('Votre question').fill(text); await page.keyboard.press('Enter'); await page.getByText('L’assistant réfléchit…').waitFor({ state: 'hidden' }); };
    await ask('Combien de biens ai-je exactement ?'); await page.getByText('Réponse directe · sans IA').waitFor(); assert.match(await page.locator('.haven-ai-bubble').last().innerText(), /4/);
    // The model itself is never called here: its stream and the confirmation are played back.
    const frames = [{ type: 'meta', engine: 'model', model: 'Claude' }, { type: 'tool', name: 'search_leads' }, { type: 'text', text: '### Relance conseillée\n\n**Nadia Roche** attend votre retour.\n\n| Lead | Étape |\n|---|---|\n| Nadia Roche | Qualifié |\n\n- Appeler avant midi\n- Proposer une visite' }, { type: 'proposal', id: 'p1', action: 'create_task', input: {}, summary: 'Créer la tâche « Relancer Nadia » pour demain.' }];
    await page.route('**/api/assistant', (r) => r.fulfill({ contentType: 'text/event-stream', body: frames.map((f) => `data: ${JSON.stringify(f)}\n\n`).join('') }));
    await page.route('**/api/assistant/confirm', (r) => r.fulfill({ json: { ok: true, message: 'Tâche créée.' } }));
    await page.locator('#haven-ai-attach').selectOption({ index: 1 }); await page.locator('.ai-attachment').waitFor();
    await ask('Que faire pour Nadia ?'); await shot(page, 'assistant-reponse'); await page.getByRole('button', { name: 'Confirmer' }).click(); await page.getByText('Tâche créée.').waitFor();
    await page.getByRole('button', { name: 'Générer la description' }).click(); await page.locator('.ai-output', { hasText: 'Relance conseillée' }).waitFor();
    await page.getByRole('button', { name: 'Supprimer la conversation' }).click(); await page.locator('dialog.modal').getByRole('button', { name: 'Supprimer', exact: true }).click(); await page.locator('.ai-start').waitFor();
    await page.unroute('**/api/assistant'); await page.unroute('**/api/assistant/confirm');
  });
  await step('website overview: identity, publishing, on/off', async () => {
    await page.goto(`${BASE}/website`); await page.locator('.site-hero').waitFor(); await shot(page, 'site'); await noOverflow(page);
    const [{ online }] = await sql("select count(*)::int as online from properties where tenant_id=$1 and published and status in ('Actif','Sous contrat')", [A]);
    assert.deepEqual((await page.locator('.stat-card .value').allInnerTexts()).map(Number), [online, online, 0, 3]);
    await page.getByLabel('Accroche').fill('Vivre près des quais.'); await page.getByLabel('Modèle de site').selectOption({ label: 'Minimal' }); await page.getByText('Demandes de visite', { exact: true }).click();
    await page.getByRole('button', { name: 'Enregistrer le site' }).click(); await page.getByText('Identité du site enregistrée.').waitFor();
    assert.equal(await page.getByLabel('Modèle de site').evaluate((e) => e.selectedOptions[0].text), 'Minimal');
    const site = async () => (await sql('select website from tenants where id=$1', [A]))[0].website;
    assert.equal((await site()).tagline, 'Vivre près des quais.'); assert.equal((await site()).visits, false);
    const row = page.locator('.v2-catalog-row', { hasText: '4 allée des Pins' });
    await row.getByRole('button', { name: 'Dépublier' }).click(); await row.getByRole('button', { name: 'Publier' }).waitFor(); await row.getByRole('button', { name: 'Publier' }).click(); await row.getByRole('button', { name: 'Dépublier' }).waitFor();
    await page.getByRole('button', { name: 'Désactiver le site' }).click(); await page.getByText('Site désactivé').waitFor(); assert.equal((await site()).enabled, false);
    await page.getByRole('button', { name: 'Activer le site' }).click(); await page.getByText('Site visible').waitFor();
  });
  await step('website personalisation: colours, sections, media', async () => {
    const site = async () => (await sql('select website from tenants where id=$1', [A]))[0].website;
    await page.getByRole('link', { name: 'Personnalisation' }).click(); await page.getByRole('button', { name: 'Émeraude' }).click(); await page.getByLabel('Police du site').selectOption({ index: 2 }); const font = await page.getByLabel('Police du site').inputValue();
    await page.getByRole('button', { name: 'Enregistrer les couleurs' }).click(); await page.getByText('Thème enregistré.').waitFor(); assert.equal((await site()).primary.toUpperCase(), '#143D35'); assert.equal((await site()).font, font); assert.equal(await page.getByLabel('Police du site').inputValue(), font);
    await page.getByRole('button', { name: 'Monter Chiffres clés' }).click(); await page.getByRole('button', { name: 'Enregistrer les sections' }).click(); await page.getByText('Sections mises à jour.').waitFor(); assert.equal((await site()).sections[0], 'figures');
    const card = page.locator('#hero-image'); await card.locator('input[type=file]').setInputFiles(`${out}/photo.jpg`); await card.getByText('photo.jpg').waitFor(); await card.getByRole('button', { name: 'Téléverser' }).click(); await card.locator('.site-media img').waitFor(); await shot(page, 'site-perso');
    await card.getByRole('button', { name: 'Retirer' }).click(); await page.locator('dialog.modal').getByRole('button', { name: 'Retirer le fichier' }).click(); await card.locator('.site-media').waitFor({ state: 'detached' }); await page.locator('dialog.modal').waitFor({ state: 'detached' }); assert.equal((await site()).heroImage, '');
  });
  await step('website domains: address, custom domain, removal', async () => {
    await sql("update tenants set plan='Premium' where id=$1", [A]); await page.goto(`${BASE}/website?tab=domains`); await shot(page, 'site-domaines');
    await page.getByLabel('Identifiant personnalisé').fill('claire-quais'); await page.getByRole('button', { name: 'Vérifier la disponibilité' }).click(); await page.getByText('Sous-domaine disponible dans HAVEN.').waitFor();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click(); await page.getByText('Sous-domaine enregistré dans HAVEN.').waitFor({ timeout: 4000 }).catch(async () => { throw new Error(`message affiché : ${await page.locator('.toast, .form-msg').allInnerTexts()}`); });
    await page.getByRole('button', { name: 'Ajouter un domaine' }).click(); await page.getByLabel('Nom de domaine').fill('claire-martin.com'); await page.getByRole('button', { name: 'Ajouter le domaine' }).click(); await page.locator('dialog.modal').waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Configurer DNS' }).click(); await page.locator('dialog.modal').getByText('Simuler la vérification de propriété').click(); await page.getByText('Simuler la validation des enregistrements').click(); await shot(page, 'site-dns', false); await page.getByRole('button', { name: /Simuler la vérification DNS/ }).click(); await page.getByText('Connecté (simulation)').waitFor();
    await page.getByRole('button', { name: 'Retirer claire-martin.com' }).click(); await page.getByRole('button', { name: 'Retirer le domaine' }).click(); await page.getByText('Aucun domaine personnalisé').waitFor();
  });
  await step('website models, micropage and studio', async () => {
    await page.goto(`${BASE}/website?tab=modeles&type=website`); await shot(page, 'site-modeles'); await noOverflow(page);
    await page.getByRole('link', { name: 'Site web Micropage' }).click(); await page.getByLabel('Introduction').fill('Bonjour'); await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click(); await page.getByText('Rien n’a changé en ligne').waitFor(); await shot(page, 'site-micropage');
    assert.equal((await sql('select draft from micropages where tenant_id=$1', [A]))[0].draft.intro, 'Bonjour');
    await page.goto(`${BASE}/website?tab=studio`); await page.frameLocator('.haven-preview iframe').locator('h1').first().waitFor({ timeout: 60000 }); await shot(page, 'site-studio');
    for (const tab of ['Identité et SEO', 'Couleurs', 'Pages et médias', 'Navigation', 'Paramètres', 'Historique']) { await page.locator('.haven-studio-tabs').getByRole('button', { name: tab }).click(); await shot(page, `studio-${tab.split(' ')[0].toLowerCase()}`, false); }
    await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click(); await page.getByText('Brouillon enregistré.').waitFor();
  });
  await step('profile and settings', async () => {
    const profile = async () => (await sql("select * from agent_profiles where user_id='33333333-3333-4333-8333-333333333333'"))[0];
    await page.goto(`${BASE}/account`); await page.getByLabel('Téléphone').fill('06 11 22 33 44'); await page.locator('#settings-form input[type=file]').setInputFiles(`${out}/photo.jpg`); await page.getByRole('button', { name: 'Enregistrer le profil' }).click(); await page.getByText('Profil enregistré.').waitFor();
    assert.equal((await profile()).phone, '06 11 22 33 44'); assert.ok((await profile()).photo_url); await page.locator('#settings-form .avatar img').waitFor();
    await page.locator('#brand-form').getByLabel('Thème').selectOption('dark'); await page.getByRole('button', { name: 'Appliquer' }).click(); await page.getByText('Préférences enregistrées.').waitFor(); assert.equal((await profile()).theme, 'dark'); assert.equal(await page.locator('#theme').inputValue(), 'dark'); assert.ok(await page.evaluate(() => document.body.classList.contains('dark')));
    await page.reload(); await page.waitForFunction(() => document.querySelector('#theme')?.value === 'dark', null, { timeout: 10000 }); await page.getByRole('switch', { name: 'Mode sombre' }).click(); assert.equal(await page.locator('#theme').inputValue(), 'light');
    await page.getByLabel('Zone d’activité').fill('Bordeaux centre'); await page.getByRole('button', { name: 'Enregistrer la localisation' }).click(); await page.getByText('Localisation enregistrée.').waitFor(); assert.equal((await profile()).activity_zone, 'Bordeaux centre');
    await page.getByLabel('Résumé hebdomadaire').click(); await page.locator('#notifications').getByText('Enregistré', { exact: true }).waitFor(); assert.equal((await profile()).notif_digest, true); assert.equal((await profile()).notif_leads, true); assert.equal(await page.getByLabel('Résumé hebdomadaire').isChecked(), true);
    await page.getByLabel('Nouveau mot de passe').fill('Motdepasse1!'); await page.getByLabel('Confirmer le mot de passe').fill('autrechose'); await page.getByRole('button', { name: 'Changer le mot de passe' }).click(); await page.getByText('ne correspondent pas').waitFor();
    await page.getByLabel('E-mail du collaborateur').fill('equipe@example.com'); await page.getByRole('button', { name: 'Ajouter le collaborateur' }).click(); await page.getByText('Collaborateur ajouté.').waitFor();
    await page.getByLabel('Rôle de equipe@example.com').selectOption('viewer'); await page.locator('.member-row').getByText('Enregistré', { exact: true }).waitFor(); assert.equal((await sql("select role from tenant_members where user_id='55555555-5555-4555-8555-555555555555'"))[0].role, 'viewer');
    await shot(page, 'parametres'); await noOverflow(page);
    await page.getByRole('button', { name: 'Retirer equipe@example.com' }).click(); await page.getByRole('button', { name: 'Retirer l’accès' }).click(); await page.getByLabel('Rôle de equipe@example.com').waitFor({ state: 'detached' }); assert.equal((await sql("select 1 from tenant_members where user_id='55555555-5555-4555-8555-555555555555'")).length, 0);
    await page.goto(`${BASE}/profile`); await page.getByText('5 informations sur 6').waitFor(); await shot(page, 'profil'); await noOverflow(page);
  });
  await step('unknown record', async () => {
    const quiet = problems.length;
    await page.goto(`${BASE}/properties/inconnu`); await page.getByText('Ce bien n’existe pas').waitFor(); await shot(page, 'bien-inconnu', false);
    problems.splice(quiet);
  });
  await step('dark lists and pages', async () => {
    await page.getByRole('switch', { name: 'Mode sombre' }).click();
    for (const [path, name] of [['/properties', 'biens-sombre'], ['/properties/bien-1', 'bien-sombre'], ['/leads', 'leads-sombre'], [`/leads/${lead[0].id}`, 'lead-sombre'], ['/pipeline', 'pipeline-sombre'], ['/appointments', 'calendrier-sombre'], ['/tasks', 'taches-sombre'], ['/analytics', 'analytics-sombre'], ['/inquiries', 'demandes-sombre'], ['/assistant', 'assistant-sombre'], ['/website', 'site-sombre'], ['/website?tab=studio', 'studio-sombre'], ['/profile', 'profil-sombre'], ['/account', 'parametres-sombre']]) { await page.goto(BASE + path); await shot(page, name); }
    await page.getByRole('switch', { name: 'Mode sombre' }).click();
  });
  await step('sign out', async () => {
    await page.getByRole('button', { name: /Mon compte/ }).click();
    await page.locator('.hv-panel').getByRole('button', { name: 'Se déconnecter' }).click();
    await page.waitForURL(/auth\/login/);
  });
  await step('sign-in and sign-up pages', async () => {
    // Same look when it opens directly and when it follows a sign-out (the CRM's styles are then still loaded).
    const look = (p) => p.evaluate(() => ['.auth-villa', '.auth-villa h2', '.auth-card', '.auth-card h1', '#login-email', '.auth-card .btn', '.auth-foot a'].map((q) => { const e = document.querySelector(q), r = e.getBoundingClientRect(), c = getComputedStyle(e); return [q, r.x, r.y, r.width, r.height, c.color, c.backgroundColor, c.fontSize, c.fontFamily].join(' '); }));
    await page.locator('.auth-card').waitFor(); await page.waitForTimeout(800); const after = await look(page);
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'fr-FR' });
    await context.addInitScript(() => { const s = document.createElement('style'); s.textContent = 'nextjs-portal{display:none}'; document.addEventListener('DOMContentLoaded', () => document.head.append(s)); });
    const fresh = await context.newPage(); fresh.setDefaultTimeout(30000);
    fresh.on('pageerror', (e) => problems.push(`${fresh.url()}: ${e.message}`));
    fresh.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) problems.push(`${fresh.url()}: ${m.text().slice(0, 4000)}`); });
    await fresh.goto(BASE); await fresh.waitForURL(/auth\/login/); await shot(fresh, 'connexion');
    assert.deepEqual(after, await look(fresh));
    await fresh.locator('input[name=email]').fill('claire@example.com'); await fresh.locator('input[name=password]').fill('mauvais'); await fresh.keyboard.press('Enter');
    await fresh.locator('.auth-card .form-msg.error', { hasText: 'Email ou mot de passe incorrect.' }).waitFor(); await shot(fresh, 'connexion-erreur');
    const theme = fresh.getByRole('switch', { name: 'Mode sombre' }); await theme.click(); assert.equal(await theme.getAttribute('aria-checked'), 'true');
    await fresh.reload(); assert.ok(await fresh.evaluate(() => document.body.classList.contains('dark'))); await shot(fresh, 'connexion-sombre');
    await fresh.getByRole('link', { name: 'Créer un compte' }).click(); await fresh.waitForURL(/sign-up/); await fresh.getByRole('heading', { name: 'Créer votre compte' }).waitFor(); await shot(fresh, 'inscription-sombre');
    await fresh.goto(`${BASE}/auth/login?error=confirmation`); await fresh.getByText('Le lien de confirmation est invalide').waitFor();
    for (const [width, height] of [[390, 844], [320, 640], [834, 1112]]) { await fresh.setViewportSize({ width, height }); await fresh.waitForTimeout(300); assert.ok(await fresh.evaluate((w) => document.documentElement.scrollWidth <= w, width), `overflow at ${width}`); await shot(fresh, `connexion-${width}`); }
    for (const demo of ['/index.html', '/login.html']) { await fresh.goto(BASE + demo); assert.ok(!fresh.url().includes('/auth/login'), `${demo} is still the demo`); }
    await context.close();
  });

  const phone = await login('claire@example.com', { viewport: { width: 390, height: 844 }, hasTouch: true });
  await step('phone', async () => {
    await shot(phone, 'dashboard-mobile'); await noOverflow(phone);
    await phone.getByRole('button', { name: 'Rétracter ou ouvrir le menu' }).click();
    await shot(phone, 'menu-mobile', false);
    await phone.keyboard.press('Escape');
    await phone.getByRole('button', { name: /Notifications/ }).click();
    await shot(phone, 'notifications-mobile', false);
  });
  await step('phone: listings and leads', async () => {
    for (const [path, name] of [['/properties', 'biens-mobile'], ['/properties/bien-1', 'bien-mobile'], ['/leads', 'leads-mobile'], [`/leads/${lead[0].id}`, 'lead-mobile'], ['/properties/new', 'bien-nouveau-mobile'], ['/pipeline', 'pipeline-mobile'], ['/appointments', 'calendrier-mobile'], ['/tasks', 'taches-mobile'], ['/analytics', 'analytics-mobile'], ['/inquiries', 'demandes-mobile'], ['/assistant', 'assistant-mobile'], ['/website', 'site-mobile'], ['/website?tab=modeles&type=micropage', 'micropage-mobile'], ['/website?tab=perso', 'perso-mobile'], ['/website?tab=domains', 'domaines-mobile'], ['/website?tab=studio', 'studio-mobile'], ['/profile', 'profil-mobile'], ['/account', 'parametres-mobile']]) { await phone.goto(BASE + path); await shot(phone, name); await noOverflow(phone); }
  });
  const tablet = await login('claire@example.com', { viewport: { width: 834, height: 1112 }, reducedMotion: 'reduce' });
  await step('tablet, reduced motion', async () => { await shot(tablet, 'dashboard-tablette'); await noOverflow(tablet); });
  const empty = await login('vide@example.com');
  await step('empty workspace', async () => { await shot(empty, 'dashboard-vide'); await empty.getByText('Aucun lead ajouté').waitFor(); });
  await step('no browser error', async () => assert.deepEqual([...new Set(problems)], []));
  await step('no unsupported request', async () => assert.deepEqual([...new Set(api.unsupported)], []));
} finally {
  fs.writeFileSync(`${out}/server.log`, log);
  await browser.close(); server.kill(); await api.stop();
}
console.log(failed ? `${failed} échec(s)` : 'Tout est bon');
process.exit(failed ? 1 : 0);
