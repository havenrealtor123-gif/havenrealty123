// End-to-end check of the micropages in a real browser, against a local fake
// Supabase running the real migrations. Never touches the production project.
//   1. build with the fake settings:  node tests/micropage.mjs build
//   2. run the checks:                node tests/micropage.mjs
//   3. rebuild normally afterwards:   npm run build
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import languages from './languages.cjs';
import theming from './micropage-theme.cjs';
import { PUBLIC_KEY, SECRET_KEY, startFakeSupabase } from './fake-supabase.mjs';

const API = 'http://127.0.0.1:39880', BASE = 'http://127.0.0.1:39874';
const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: API, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLIC_KEY, SUPABASE_SECRET_KEY: SECRET_KEY, NEXT_PUBLIC_MAP_STYLE_URL: `${API}/style.json`, GEOCODER_URL: `${API}/search`, ANTHROPIC_API_KEY: '' };
const next = 'node_modules/next/dist/bin/next';
if (process.argv[2] === 'build') process.exit(spawnSync(process.execPath, [next, 'build'], { env, stdio: 'inherit' }).status ?? 1);

const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
const ownerA = '33333333-3333-4333-8333-333333333333', ownerB = '44444444-4444-4444-8444-444444444444';
const SECRET = { address: '99 impasse Confidentielle', lat: 9.654321, lng: -13.543219 };
const MODELS = ['essentiel', 'immersion', 'carnet', 'riviera', 'mosaique'];
const out = 'test-results/micropage'; fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });

const api = await startFakeSupabase(39880);
const rows = async (sql, params) => (await api.db.query(sql, params)).rows;
await api.addUser(ownerA, 'awa@example.com', 'Motdepasse1!');
await api.addUser(ownerB, 'bilal@example.com', 'Motdepasse1!');
const site = (title, more) => JSON.stringify({ title, bio: `Bonjour, je suis ${title}.`, publicPhone: '+224 620 00 00 01', publicEmail: 'contact@example.com', ...more });
await api.db.query('insert into tenants(id,name,website) values ($1,$2,$3),($4,$5,$6)', [A, 'Agence Awa', site('Awa Camara'), B, 'Agence Bilal', site('Bilal Sow', { publicPhone: '+224 620 00 00 02' })]);
await api.db.query("insert into tenant_members values ($1,$2,'owner'),($3,$4,'owner')", [A, ownerA, B, ownerB]);
await api.db.query("insert into sites(tenant_id,slug,enabled) values ($1,'awa',true),($2,'bilal',true)", [A, B]);
await api.db.query("insert into agent_profiles(user_id,currency,country) values ($1,'GNF','GN'),($2,'XOF','SN') on conflict (user_id) do update set currency=excluded.currency, country=excluded.country", [ownerA, ownerB]).catch(async (e) => { console.log('agent_profiles:', e.message); });
const add = (t, id, p) => { const all = { tenant_id: t, id, address: `${id} rue publique`, city: 'Conakry', type: 'Maison', transaction: 'Vente', status: 'Actif', price: 1000, published: true, ...p }; const k = Object.keys(all); return api.db.query(`insert into properties(${k}) values (${k.map((_, i) => `$${i + 1}`)})`, Object.values(all)); };
await add(A, 'maison', { title: 'Maison familiale', neighborhood: 'Kipé', price: 2500000000, surface: 240, bedrooms: 4, rooms: 6, baths: 2, description: 'Grande maison avec cour.', latitude: 9.6, longitude: -13.65, created_at: '2026-12-01' });
await add(A, 'villa', { address: SECRET.address, title: 'Villa au calme', neighborhood: 'Nongo', type: 'Villa', price: 4100000000, bedrooms: 5, location_mode: 'area', latitude: SECRET.lat, longitude: SECRET.lng, area_latitude: 9.63, area_longitude: -13.6, created_at: '2026-12-05' });
await add(A, 'terrain', { city: 'Kindia', type: 'Terrain', price: 300000000, surface: 800, created_at: '2026-12-03' });
await add(A, 'appart', { title: 'Appartement meublé', neighborhood: 'Kipé', type: 'Appartement', transaction: 'Location', price: 9000000, created_at: '2026-12-02' });
await add(A, 'vendu', { title: 'Bien vendu', neighborhood: 'Dixinn', status: 'Vendu', published: false });
await add(A, 'brouillon', { title: 'Bien brouillon', neighborhood: 'Taouyah', status: 'Brouillon', published: false });
await add(B, 'studio', { title: 'Studio de Bilal', city: 'Dakar', neighborhood: 'Almadies', price: 45000000 });
const gps = (color) => sharp({ create: { width: 1400, height: 900, channels: 3, background: color } }).jpeg().withExif({ IFD0: { Make: 'Phone' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '9/1 39/1 15/1', GPSLongitudeRef: 'W', GPSLongitude: '13/1 32/1 35/1' } }).toBuffer();
const put = async (id, color) => api.files.set(`haven-media/${A}/properties/${id}/1.jpg`, { bytes: await gps(color), mime: 'image/jpeg', id, created: '2026-12-01' });
await put('maison', '#c98d5b'); await put('villa', '#5b8dc9'); await put('terrain', '#7fae6a');

const server = spawn(process.execPath, [next, 'start', '--hostname', '127.0.0.1', '--port', '39874'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; server.stdout.on('data', (d) => { log += d; }); server.stderr.on('data', (d) => { log += d; });
let browser, failed = 0, passed = 0;
const step = async (name, work) => { try { await work(); passed++; console.log(`PASS: ${name}`); } catch (error) { failed++; console.log(`FAIL: ${name}\n   ${String(error.message).split('\n').slice(0, 6).join('\n   ')}`); } };
try {
  for (let i = 0; i < 60; i++) { try { await fetch(`${BASE}/login.html`); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const problems = [];
  const open = async (context) => {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', (e) => problems.push(`${page.url()}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|status of 404/.test(m.text())) problems.push(`${page.url()}: ${m.text()}`); });
    return page;
  };
  const session = async (options = {}) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR', reducedMotion: 'reduce', ...options });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, (route) => route.abort());
    return open(context);
  };
  const login = async (page, email) => {
    await page.goto(`${BASE}/auth/login`);
    await page.locator('input[name=email]').fill(email); await page.locator('input[name=password]').fill('Motdepasse1!');
    await page.locator('button[type=submit]').click(); await page.waitForURL((u) => !u.pathname.startsWith('/auth'));
  };
  const visitor = await session();
  const agentA = await session(), agentB = await session();
  await login(agentA, 'awa@example.com'); await login(agentB, 'bilal@example.com');
  const home = `${BASE}/vitrine/${A}`, modeles = `${BASE}/website?tab=modeles&type=micropage`;
  const text = async (page, url) => { await page.goto(url); return page.locator('body').innerText(); };
  const save = async (page) => { await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click(); await page.getByText('Brouillon enregistré. Rien').waitFor(); };

  await step('1. site complet en ligne par défaut, sans micropage ni feuille de style ajoutée', async () => {
    await visitor.goto(home);
    assert.equal(await visitor.locator('.mp').count(), 0);
    assert.equal(await visitor.locator('link[href*="micropage.css"]').count(), 0);
  });
  // English visitor: no French source text may remain, outside what the agent wrote.
  const english = await session({ locale: 'en-US' });
  const french = Object.entries(languages.EN).filter(([fr, en]) => fr.trim() !== en.trim() && !['Location', 'Description'].includes(fr)).map(([fr]) => fr.trim());
  const leftovers = async (page) => {
    const texts = await page.evaluate(() => { const out = []; const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n = walk.nextNode(); n; n = walk.nextNode()) if (!n.parentElement.closest('script,style')) out.push(n.textContent.trim()); for (const e of document.querySelectorAll('[aria-label],[placeholder],[alt],[title]')) for (const a of ['aria-label', 'placeholder', 'alt', 'title']) if (e.getAttribute(a)) out.push(e.getAttribute(a).trim()); return out.filter(Boolean); });
    return [...new Set(texts.filter((x) => french.includes(x) || / m²|chambres?\b|\bbiens?\b|\bmois\b/.test(x)))];
  };
  await step('anglais: les 5 sites complets, toutes les pages, sans texte français restant', async () => {
    const [{ website }] = await rows('select website from tenants where id=$1', [A]);
    for (const layout of ['prestige', 'luxury', 'modern', 'minimal', 'corporate']) {
      await rows("update tenants set website = website || jsonb_build_object('layout', $2::text) where id=$1", [A, layout]);
      for (const view of ['', 'properties', 'featured', 'detail&id=maison', 'detail&id=x', 'services', 'about', 'neighborhoods', 'testimonials', 'blog', 'article&post=1', 'article&post=9', 'projects', 'privacy', 'faq', 'contact', 'favorites']) {
        await english.goto(`${home}${view ? `?view=${view}` : ''}`); await english.locator(`#app[data-haven-layout=${layout}][lang=en]`).waitFor();
        assert.deepEqual(await leftovers(english), [], `${layout} ${view}`);
      }
      await english.goto(home); await english.screenshot({ path: `${out}/en-${layout}.png`, fullPage: true });
    }
    await rows('update tenants set website=$2 where id=$1', [A, website]);
    assert.equal(await english.evaluate(() => document.documentElement.lang), 'en');
  });
  await step('anglais: SQ FT, filtres et fenêtre de contact du site complet', async () => {
    const list = await text(english, `${home}?view=properties`); assert.match(list, /2,583 SQ FT/); assert.match(list, /4 bd/);
    await english.locator('select[name=type]').selectOption({ label: 'House' }); await english.locator('select[name=transaction]').selectOption({ label: 'For sale' }); await english.getByRole('button', { name: 'Search' }).click(); await english.waitForURL(/type=Maison/);
    assert.equal(await english.locator('.hw-property').count(), 1);
    await english.locator('[data-contact-trigger]:visible').first().click(); await english.getByRole('dialog').waitFor(); assert.deepEqual(await leftovers(english), []);
    assert.deepEqual(await english.getByRole('dialog').locator('option').evaluateAll((o) => o.map((e) => [e.value, e.textContent])), [['Contact', 'Contact'], ['Visite', 'Visit'], ['Vente / estimation', 'Selling / valuation']]);
  });
  await step('textes modifiés dans le Studio conservés, menu par défaut traduit', async () => {
    const published = { navigation: [{ view: 'home', label: 'Accueil' }, { view: 'about', label: 'Mon histoire' }], content: { 'home:hero:subtitle': 'Mon sous-titre', ['footer:text:Explorer:0']: 'Mes liens', ['footer:text:Informations:0']: 'Informations' } };
    await rows('update sites set published=$2 where tenant_id=$1', [A, JSON.stringify(published)]);
    for (const [page, start] of [[english, 'Home'], [visitor, 'Accueil']]) {
      await page.goto(home); await page.getByText('Mes liens').waitFor(); await page.getByText('Mon sous-titre').waitFor();
      assert.deepEqual((await page.locator('.hw-nav > a').allInnerTexts()).map((x) => x.toLowerCase()), [start.toLowerCase(), 'mon histoire']);
      assert.ok((await page.locator('.hw-footer h4').allTextContents()).includes(page === english ? 'Information' : 'Informations'));
    }
    await rows('update sites set published=null where tenant_id=$1', [A]).catch(() => rows("update sites set published='{}' where tenant_id=$1", [A]));
  });
  await step('langue: allemand vers anglais, français par défaut sans préférence', async () => {
    const get = async (lang) => (await fetch(home, { headers: lang ? { 'accept-language': lang } : {} })).text();
    assert.match(await get('de-DE'), /Contact me/); assert.match(await get('fr-CA,en;q=0.5'), /Contactez-moi/); assert.match(await get(''), /Contactez-moi/);
  });
  await step('modèles non publiés: rien n’apparaît dans le CRM', async () => { assert.match(await text(agentA, modeles), /Aucun modèle de micropage/); });
  await api.db.exec("update template_versions set status='published' where template_id like 'micropage-%'");

  await step('2. cinq modèles proposés dans l’onglet Micropage, cinq dans Site web complet', async () => {
    await agentA.goto(modeles);
    assert.equal(await agentA.locator('.mpe-model.is-choice').count(), 5);
    await agentA.screenshot({ path: `${out}/crm-micropage.png`, fullPage: true });
    await agentA.getByRole('link', { name: /Site web complet/ }).click();
    await agentA.waitForURL(/type=website/);
    assert.equal(await agentA.locator('.mpe-model').count(), 5);
    await agentA.screenshot({ path: `${out}/crm-site-complet.png`, fullPage: true });
  });
  await step('3a. personnaliser et enregistrer un brouillon ne change rien en ligne', async () => {
    await agentA.goto(modeles);
    await agentA.getByLabel('Nom affiché').fill('Awa Camara Immobilier');
    await agentA.getByLabel('Introduction').fill('Votre agente à Conakry.');
    await agentA.getByLabel('Instagram').fill('@awa.immo');
    await agentA.getByLabel('Chiffre', { exact: true }).fill('120+');
    await agentA.getByLabel('Légende').fill('familles accompagnées');
    await agentA.getByRole('button', { name: 'Ajouter' }).click();
    await agentA.getByLabel('Avis 1').fill('Un accompagnement sérieux.');
    await agentA.getByLabel('Nom', { exact: true }).fill('Mariama');
    await agentA.getByLabel('Note').selectOption('5');
    await agentA.getByLabel('Photo', { exact: true }).setInputFiles({ name: 'p.jpg', mimeType: 'image/jpeg', buffer: await gps('#884422') });
    await agentA.locator('.mpe-media img').first().waitFor();
    await save(agentA);
    await visitor.goto(home); assert.equal(await visitor.locator('.mp').count(), 0);
  });
  await step('lien de réseau social invalide refusé avec un message', async () => {
    await agentA.getByLabel('Facebook').fill('https://evil.example/x');
    await agentA.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
    await agentA.getByText('Le lien Facebook n’est pas valide.').waitFor();
    await agentA.getByLabel('Facebook').fill('');
  });
  await step('photo téléversée: position GPS retirée', async () => {
    const [key] = [...api.files.keys()].filter((k) => k.includes(`${A}/micropage/`));
    assert.ok(key); assert.equal((await sharp(api.files.get(key).bytes).metadata()).exif, undefined);
  });
  await step('3b. aperçu réservé au membre de l’espace', async () => {
    assert.match(await text(agentA, `${home}?apercu=micropage`), /Awa Camara Immobilier/);
    await visitor.goto(`${home}?apercu=micropage`); assert.equal(await visitor.locator('.mp').count(), 0);
    await agentB.goto(`${home}?apercu=micropage`); assert.equal(await agentB.locator('.mp').count(), 0);
  });
  await step('aperçu: le formulaire n’envoie rien', async () => {
    await agentA.goto(`${home}?apercu=micropage`);
    await agentA.locator('[data-mp-open=contact]:visible').first().click();
    const d = agentA.getByRole('dialog');
    await d.getByLabel('Votre projet').selectOption('Acheter'); await d.getByLabel('Nom').fill('T'); await d.getByLabel('E-mail').fill('t@example.com'); await d.getByLabel('Téléphone').fill('620000000'); await d.getByLabel('Message').fill('x'); await d.getByRole('checkbox').check();
    await d.getByRole('button', { name: 'Envoyer ma demande' }).click(); await d.getByText('Ceci est un aperçu').waitFor();
    assert.equal((await rows('select 1 from leads')).length, 0);
  });
  await step('3c/4. publier remplace le site complet en ligne, sans le supprimer', async () => {
    const [before] = await rows('select website from tenants where id=$1', [A]);
    await agentA.goto(modeles);
    await agentA.getByRole('button', { name: 'Publier la micropage' }).click(); await agentA.getByRole('button', { name: 'Confirmer' }).click();
    await agentA.getByText('Votre micropage est en ligne.').waitFor();
    await visitor.goto(home); await visitor.locator('.mp[data-model=essentiel]').waitFor();
    assert.deepEqual((await rows('select website from tenants where id=$1', [A]))[0], before);
  });
  await step('ordre des sections du mobile conforme', async () => {
    await visitor.setViewportSize({ width: 390, height: 844 }); await visitor.goto(home);
    const order = ['Awa Camara Immobilier', 'Voir tous les biens disponibles', 'Biens à la une', 'Explorez les secteurs couverts par votre agent immobilier', 'Programmer une visite', '120+', 'Me contacter', 'Appeler', 'WhatsApp', 'Un accompagnement sérieux.', 'Enregistrer mon contact'];
    const body = await visitor.locator('.mp').innerText(); let from = -1;
    for (const item of order) { const at = body.indexOf(item, from + 1); assert.ok(at > from, `« ${item} » absent ou mal placé`); from = at; }
    await visitor.setViewportSize({ width: 1440, height: 900 });
  });
  await step('8. liste complète, plus récents d’abord, brouillon et vendu absents', async () => {
    await visitor.goto(home); await visitor.getByRole('link', { name: 'Voir tous les biens disponibles' }).first().click(); await visitor.waitForURL(/view=properties/);
    assert.deepEqual(await visitor.locator('.mp-card h3').allInnerTexts(), ['Villa au calme', 'Terrain, Kindia', 'Appartement meublé', 'Maison familiale']);
    await visitor.screenshot({ path: `${out}/liste.png`, fullPage: true });
  });
  await step('9. secteurs: nombre de biens, clic, secteurs vides masqués', async () => {
    await visitor.goto(home);
    const areas = await visitor.locator('.mp-area').allInnerTexts();
    assert.equal(areas.length, 3); assert.ok(areas.some((x) => /Kipé\s*2 biens/.test(x)), areas.join('|')); assert.ok(!areas.join().match(/Dixinn|Taouyah/));
    await visitor.locator('.mp-area', { hasText: 'Kipé' }).click(); await visitor.waitForURL(/secteur=/);
    assert.deepEqual(await visitor.locator('.mp-card h3').allInnerTexts(), ['Appartement meublé', 'Maison familiale']);
  });
  await step('8/10. fiche en adresse exacte: adresse, prix, carte', async () => {
    await visitor.goto(`${home}?view=detail&id=maison`);
    const body = await visitor.locator('body').innerText();
    assert.match(body, /maison rue publique/); assert.match(body, /2.500.000.000/); assert.match(body, /Pièces\s*6/i);
    await visitor.locator('.maplibregl-canvas').waitFor(); await visitor.locator('.maplibregl-marker').waitFor();
    await visitor.screenshot({ path: `${out}/fiche.png`, fullPage: true });
  });
  await step('10. mode secteur: adresse et position exactes absentes de tout ce que reçoit le navigateur (micropage)', async () => {
    const leak = async (page) => { for (const q of ['', '?view=properties', '?view=detail&id=villa', '?view=contact&bien=villa', '?view=properties&secteur=conakry.nongo']) { const res = await page.request.get(home + q); const html = await res.text(); for (const s of [SECRET.address, '9.6543', '13.5432', 'Confidentielle']) assert.ok(!html.includes(s), `${s} dans ${q || 'accueil'}`); } };
    await leak(visitor);
    await visitor.goto(`${home}?view=detail&id=villa`); await visitor.locator('.maplibregl-canvas').waitFor();
    assert.equal(await visitor.locator('.maplibregl-marker').count(), 0);
    const direct = await (await fetch(`${API}/rest/v1/rpc/haven_public_micropage_listings`, { method: 'POST', headers: { apikey: PUBLIC_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ target: A }) })).text();
    assert.ok(direct.includes('Villa au calme') && !direct.includes('Confidentielle') && !direct.includes('9.6543'));
  });
  // --- Property search
  const cards = (page) => page.locator('.mp-card h3').allInnerTexts();
  await step('recherche: formulaire de l’accueil, page de résultats, retour depuis la fiche', async () => {
    await rows("update properties set features='{piscine,garage}', zip='00224' where id='maison'"); await rows("update properties set features='{piscine}', zip='99999' where id='villa'");
    await visitor.goto(home); const form = visitor.getByRole('search');
    assert.equal(await form.getByLabel('Acheter').isChecked(), true);
    await form.getByLabel('Lieu').fill('conakry'); await form.getByLabel('Chambres').selectOption('3'); await form.getByText('Filtres avancés').click(); await form.getByLabel('Piscine').check();
    await visitor.screenshot({ path: `${out}/recherche-accueil.png` });
    await form.getByRole('button', { name: 'Rechercher les biens' }).click(); await visitor.waitForURL(/view=properties/);
    assert.ok(!/prix_min|surface|tri=/.test(visitor.url()), visitor.url());
    assert.equal(await visitor.locator('h1').innerText(), '2 biens trouvés'); assert.deepEqual(await cards(visitor), ['Villa au calme', 'Maison familiale']);
    await visitor.getByRole('search').getByLabel('Garage').check(); await visitor.getByRole('search').getByRole('button', { name: 'Rechercher', exact: true }).click(); await visitor.waitForURL(/equip=garage/);
    assert.deepEqual(await cards(visitor), ['Maison familiale']); assert.equal(await visitor.locator('h1').innerText(), '1 bien trouvé');
    await visitor.locator('.mp-card').click(); await visitor.waitForURL(/view=detail/); assert.deepEqual(await visitor.locator('.mp-tags li').allInnerTexts(), ['Piscine', 'Garage']);
    await visitor.getByRole('link', { name: 'Résultats de recherche' }).click(); await visitor.waitForURL(/view=properties/); assert.deepEqual(await cards(visitor), ['Maison familiale']);
    await visitor.getByRole('link', { name: 'Effacer les filtres' }).click(); await visitor.getByRole('heading', { name: 'Tous les biens disponibles' }).waitFor(); assert.equal((await cards(visitor)).length, 4);
  });
  await step('recherche: tri, secteurs avec filtres, prix inversés, aucun résultat, adresse incorrecte', async () => {
    await visitor.goto(`${home}?view=properties`); await visitor.getByLabel('Trier par').selectOption('prix-asc'); await visitor.waitForURL(/tri=prix-asc/);
    assert.deepEqual(await cards(visitor), ['Appartement meublé', 'Terrain, Kindia', 'Maison familiale', 'Villa au calme']);
    await visitor.goto(`${home}?view=properties&transaction=Vente`); await visitor.locator('.mp-chips a', { hasText: 'Kipé (1)' }).click(); await visitor.waitForURL(/secteur=/); assert.deepEqual(await cards(visitor), ['Maison familiale']);
    await visitor.getByRole('search').getByLabel('Prix min.').fill('900'); await visitor.getByRole('search').getByLabel('Prix max.').fill('100'); await visitor.getByRole('search').getByRole('button', { name: 'Rechercher', exact: true }).click();
    await visitor.getByRole('alert').filter({ hasText: 'Le prix minimum dépasse' }).waitFor(); assert.ok(!visitor.url().includes('prix_min'));
    await visitor.goto(`${home}?view=properties&prix_min=900&prix_max=100`); assert.equal((await cards(visitor)).length, 0);
    await visitor.goto(`${home}?view=properties&lieu=introuvable`); await visitor.getByText('Aucun bien ne correspond').waitFor(); await visitor.screenshot({ path: `${out}/recherche-vide.png` });
    const odd = await text(visitor, `${home}?view=properties&chambres=abc&page=-9&tri=%00&equip=<script>&type=x`); assert.match(odd, /4 biens trouvés/);
  });
  await step('recherche: code postal trouvé en adresse exacte, jamais pour un bien en mode secteur', async () => {
    await visitor.goto(`${home}?view=properties&lieu=00224`); assert.deepEqual(await cards(visitor), ['Maison familiale']);
    for (const lieu of ['99999', 'Confidentielle']) { await visitor.goto(`${home}?view=properties&lieu=${lieu}`); assert.equal((await cards(visitor)).length, 0); }
    for (const q of ['?view=properties', '?view=properties&equip=piscine', '']) { const html = await (await visitor.request.get(home + q)).text(); for (const s of [SECRET.address, '9.6543', '13.5432', '99999']) assert.ok(!html.includes(s), `${s} ${q}`); }
    const direct = await (await fetch(`${API}/rest/v1/rpc/haven_public_search_listings`, { method: 'POST', headers: { apikey: PUBLIC_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ target: A }) })).text();
    assert.ok(direct.includes('Villa au calme') && !/Confidentielle|9\.6543|99999|Bien brouillon/.test(direct));
  });
  await step('carte des résultats: prix, clic, biens au même endroit regroupés, bien sans position signalé', async () => {
    await visitor.goto(`${home}?view=properties`); await visitor.locator('.mp-pin').first().waitFor();
    assert.equal(await visitor.locator('.mp-pin').count(), 2); assert.equal(await visitor.locator('.mp-pin.is-area').count(), 1);
    await visitor.getByText('2 biens sans position précisée').waitFor();
    const pin = visitor.getByRole('button', { name: /Maison familiale/ }); assert.match(await pin.innerText(), /2,5\sMd/); await pin.click();
    const pop = visitor.locator('.mp-pop'); assert.match(await pop.innerText(), /Maison familiale/); await visitor.screenshot({ path: `${out}/resultats-carte.png` });
    await pop.click(); await visitor.waitForURL(/view=detail&id=maison/);
    await add(A, 'voisin', { title: 'Maison voisine', neighborhood: 'Kipé', latitude: 9.6, longitude: -13.65 });
    await visitor.goto(`${home}?view=properties`); await visitor.locator('.mp-pin.is-group').click(); assert.equal(await visitor.locator('.mp-pop').count(), 2);
    await rows("delete from properties where id='voisin'");
  });
  await step('dessiner une zone: tracé, filtre, combinaison, redessin, effacement, trop petite, zone vide', async () => {
    const draw = async (page, points) => { await page.locator('.mp-sheet').waitFor(); const box = await page.locator('.mp-sheet').boundingBox(); const to = ([x, y]) => [box.x + x, box.y + y]; await page.mouse.move(...to(points[0])); await page.mouse.down(); for (const p of points.slice(1)) await page.mouse.move(...to(p), { steps: 6 }); await page.mouse.up(); };
    const around = async (page, name, r = 45) => { const [m, p] = [await page.locator('.mp-results-map').boundingBox(), await page.getByRole('button', { name }).boundingBox()]; const [x, y] = [p.x - m.x + p.width / 2, p.y - m.y + p.height / 2]; return Array.from({ length: 13 }, (_, i) => [x + r * Math.cos(i * Math.PI / 6), y + r * Math.sin(i * Math.PI / 6)]); };
    await visitor.goto(`${home}?view=properties`); await visitor.locator('.mp-pin').first().waitFor();
    await visitor.getByRole('button', { name: 'Dessiner une zone' }).click(); { const m = await visitor.locator('.mp-results-map').boundingBox(); assert.ok(m.y >= 0 && m.y + m.height <= 901, `carte entière à l’écran: ${m.y} ${m.height}`); } await visitor.getByText('Entourez la zone voulue').waitFor(); await draw(visitor, [[150, 200], [153, 203]]); await visitor.getByText('Zone trop petite').waitFor(); assert.doesNotMatch(visitor.url(), /zone=/);
    await visitor.keyboard.press('Escape'); assert.equal(await visitor.locator('.mp-sheet').count(), 0);
    await visitor.getByRole('button', { name: 'Dessiner une zone' }).click(); await draw(visitor, await around(visitor, /Maison familiale/)); await visitor.waitForURL(/zone=/); await visitor.getByText('1 bien dans cette zone').waitFor(); assert.deepEqual(await cards(visitor), ['Maison familiale']); await visitor.locator('.mp-pin').first().waitFor(); assert.equal(await visitor.locator('.mp-pin').count(), 1); await visitor.waitForTimeout(500); await visitor.screenshot({ path: `${out}/zone.png` });
    const shared = visitor.url(); await visitor.goto(shared); assert.deepEqual(await cards(visitor), ['Maison familiale']);
    await visitor.getByRole('search').getByLabel('Prix max.').fill('10'); await visitor.getByRole('button', { name: 'Rechercher', exact: true }).click(); await visitor.waitForURL(/prix_max=10/); assert.match(visitor.url(), /zone=/); await visitor.getByRole('heading', { name: 'Aucun bien dans cette zone' }).waitFor(); await visitor.getByRole('button', { name: 'Redessiner' }).waitFor(); await visitor.screenshot({ path: `${out}/zone-vide.png` });
    await visitor.goto(shared); await visitor.getByRole('button', { name: 'Effacer la zone' }).click(); await visitor.waitForURL((url) => !url.search.includes('zone=')); await visitor.getByText('4 biens trouvés').waitFor(); await visitor.goBack(); await visitor.getByText('1 bien dans cette zone').waitFor();
    // A masked address answers to its shown area only, never to its real position.
    const near = (lat, lng) => [[lat - 0.002, lng - 0.002], [lat - 0.002, lng + 0.002], [lat + 0.002, lng + 0.002], [lat + 0.002, lng - 0.002]].flat().map((n) => n.toFixed(4)).join('_');
    const [villa] = await rows("select latitude, longitude, area_latitude, area_longitude from properties where id='villa'");
    await visitor.goto(`${home}?view=properties&zone=${near(villa.latitude, villa.longitude)}`); assert.deepEqual(await cards(visitor), []); await visitor.goto(`${home}?view=properties&zone=${near(villa.area_latitude, villa.area_longitude)}`); assert.deepEqual(await cards(visitor), ['Villa au calme']);
    await visitor.goto(`${home}?view=properties&zone=%3Cscript%3E`); assert.equal((await cards(visitor)).length, 4);
  });
  await step('dessiner une zone au doigt sur mobile: la carte reste affichée', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'fr-FR' }); const page = await context.newPage(); await page.goto(`${home}?view=properties`);
    await page.getByRole('button', { name: 'Afficher la carte' }).tap(); await page.getByRole('button', { name: 'Dessiner une zone' }).tap(); const box = await page.locator('.mp-sheet').boundingBox(); const pin = await page.getByRole('button', { name: /Maison familiale/ }).boundingBox(); const top = box.y; await page.screenshot({ path: `${out}/zone-mobile-avant.png` });
    const cdp = await context.newCDPSession(page); const finger = (type, a) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: Math.max(box.x + 3, Math.min(box.x + box.width - 3, pin.x + pin.width / 2 + 45 * Math.cos(a))), y: pin.y + pin.height / 2 + 45 * Math.sin(a) }] });
    await finger('touchStart', 0); for (let i = 1; i <= 24; i++) await finger('touchMove', i * Math.PI / 12); await finger('touchEnd'); await page.waitForURL(/zone=/); await page.getByText('1 bien dans cette zone').waitFor(); await page.waitForTimeout(700); await page.screenshot({ path: `${out}/zone-mobile.png` }); const after = await page.locator('.mp-results-map').boundingBox(); assert.ok(Math.abs(after.y - top) < 60, `carte déplacée de ${after.y - top}`);
    await page.getByRole('button', { name: 'Afficher la liste' }).tap(); assert.deepEqual(await cards(page), ['Maison familiale']); await context.close();
  });
  await step('sans position exacte: zone de la ville sur la carte et la fiche, adresse conservée', async () => {
    await rows("update properties set area_latitude=10.056, area_longitude=-12.865 where id='terrain'");
    await visitor.goto(`${home}?view=properties`); await visitor.locator('.mp-pin').first().waitFor(); assert.match(await visitor.getByRole('button', { name: /Terrain, Kindia/ }).getAttribute('class'), /is-area/); await visitor.getByText('1 bien sans position précisée').waitFor();
    await visitor.goto(`${home}?view=detail&id=terrain`); await visitor.locator('.maplibregl-canvas').waitFor(); assert.equal(await visitor.locator('.maplibregl-marker').count(), 0); assert.match(await visitor.locator('body').innerText(), /terrain rue publique/);
    await rows("update properties set area_latitude=null, area_longitude=null where id='terrain'");
  });
  await step('formulaire compact: choix sur sa propre ligne, hauteur limitée, sur les 5 modèles', async () => {
    for (const model of MODELS) for (const [view, limit] of [['', 235], ['&view=properties', 175]]) {
      await agentA.setViewportSize({ width: 1440, height: 900 }); await agentA.goto(`${home}?apercu=micropage&modele=${model}${view}`); const form = agentA.getByRole('search'), [box, deal, place, go] = [await form.boundingBox(), await form.locator('.mp-deal').boundingBox(), await form.locator('.is-place').boundingBox(), await form.locator('.mp-go').boundingBox()];
      assert.ok(deal.y + deal.height <= place.y, model); assert.ok(box.height <= limit, `${model} ${view} ${box.height}`); if (view) assert.ok(Math.abs(go.y + go.height - place.y - place.height) < 3, model);
      await form.getByText('Filtres avancés').click(); const [extra, below] = [await form.locator('.mp-extras').boundingBox(), await form.locator('.mp-go').boundingBox()]; assert.ok(extra.y > below.y + below.height, `filtres sous les champs ${model} ${view}`); await form.screenshot({ path: `${out}/filtres-${model}${view ? '-liste' : ''}.png` });
    }
  });
  await step('mobile: filtres repliés, passage de la liste à la carte', async () => {
    await visitor.setViewportSize({ width: 390, height: 844 }); await visitor.goto(`${home}?view=properties&transaction=Vente`);
    assert.equal(await visitor.getByLabel('Lieu').isVisible(), false); assert.equal(await visitor.locator('.maplibregl-canvas').count(), 0);
    await visitor.getByRole('button', { name: 'Afficher la carte' }).click(); await visitor.locator('.mp-pin').first().waitFor(); assert.equal(await visitor.locator('.mp-card').first().isVisible(), false);
    await visitor.screenshot({ path: `${out}/resultats-mobile-carte.png` });
    await visitor.getByRole('button', { name: 'Afficher la liste' }).click(); assert.equal(await visitor.locator('.mp-card').first().isVisible(), true);
    await visitor.getByRole('button', { name: 'Filtres (1)' }).click(); await visitor.getByRole('search').getByLabel('Lieu').waitFor(); await visitor.screenshot({ path: `${out}/resultats-mobile-filtres.png`, fullPage: true });
    await visitor.setViewportSize({ width: 1440, height: 900 });
  });
  await step('pagination: 12 biens par page, critères conservés', async () => {
    for (let i = 1; i <= 25; i++) await add(A, `lot${i}`, { title: `Lot ${i}`, city: 'Labé', price: i, latitude: 9.5 + i / 100, longitude: -13.6 - i / 90 });
    await visitor.goto(`${home}?view=properties&lieu=labe&tri=prix-asc`); assert.equal((await cards(visitor)).length, 12); await visitor.getByText('Page 1 sur 3').waitFor();
    await visitor.screenshot({ path: `${out}/resultats-nombreux.png`, fullPage: true });
    await visitor.getByRole('link', { name: 'Suivant' }).click(); await visitor.getByText('Page 2 sur 3').waitFor(); assert.equal((await cards(visitor))[0], 'Lot 13');
    await visitor.goto(`${home}?view=properties&lieu=labe&page=99`); assert.equal((await cards(visitor)).length, 1);
    await rows("delete from properties where id like 'lot%'");
  });
  await step('sans JavaScript: la recherche fonctionne', async () => {
    const context = await browser.newContext({ javaScriptEnabled: false, locale: 'fr-FR' }); const page = await context.newPage(); await page.goto(home);
    await page.getByLabel('Lieu').fill('kindia'); await page.getByRole('button', { name: 'Rechercher les biens' }).click(); await page.waitForURL(/view=properties/); assert.deepEqual(await cards(page), ['Terrain, Kindia']); await context.close();
  });
  await step('10. bien sans position: pas de carte, pas d’erreur', async () => { await visitor.goto(`${home}?view=detail&id=terrain`); assert.equal(await visitor.locator('.mp-map').count(), 0); });
  await step('bien indisponible ou d’un autre agent: message clair', async () => { for (const id of ['vendu', 'brouillon', 'studio', 'inconnu']) assert.match(await text(visitor, `${home}?view=detail&id=${id}`), /n’est plus disponible/); });
  await step('accès direct aux données fermé aux visiteurs', async () => {
    const call = (path, body) => fetch(`${API}/rest/v1/${path}`, { method: body ? 'POST' : 'GET', headers: { apikey: PUBLIC_KEY, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    for (const t of ['micropages?select=*', 'public_form_hits?select=*', 'leads?select=*']) { const r = await call(t); const d = await r.json(); assert.ok(r.status >= 400 || d.length === 0, `${t} ${JSON.stringify(d)}`); }
    assert.ok((await call('rpc/haven_public_request', { target: A, visitor: 'x', contact_name: 'x', contact_email: 'x@example.com', message: 'x' })).status >= 400);
    assert.ok((await call('rpc/haven_save_micropage', { target: A, content: {} })).status >= 400);
  });

  const fill = async (d, email) => { await d.getByLabel('Nom').fill('Fatou Bah'); await d.getByLabel('E-mail').fill(email); await d.getByLabel('Téléphone').fill('+224 621 11 22 33'); await d.getByLabel('Message').fill('Je suis intéressée.'); await d.getByRole('checkbox').check(); };
  await step('11a. visite depuis une fiche: bien présélectionné, lead chez le bon agent', async () => {
    await visitor.goto(`${home}?view=detail&id=maison`); await visitor.getByRole('link', { name: 'Programmer une visite' }).first().click();
    const d = visitor.getByRole('dialog'); assert.equal(await d.getByLabel('Bien concerné').inputValue(), 'maison');
    await visitor.screenshot({ path: `${out}/formulaire-visite.png` });
    await d.getByRole('button', { name: 'Envoyer ma demande' }).click(); assert.equal((await rows('select 1 from inquiries')).length, 0); // champs requis
    await fill(d, 'Fatou@Example.com');
    await d.getByLabel('Date souhaitée').fill('2027-03-15'); await d.getByLabel('Heure souhaitée').fill('10:30'); await visitor.waitForTimeout(1600);
    await d.getByRole('button', { name: 'Envoyer ma demande' }).click(); await d.getByText('Votre demande a bien été envoyée').waitFor();
    const [lead] = await rows('select tenant_id, email, source from leads'); assert.deepEqual(lead, { tenant_id: A, email: 'fatou@example.com', source: 'Vitrine' });
    const [q] = await rows('select kind, property_id, details from inquiries'); assert.equal(q.kind, 'Visite'); assert.equal(q.property_id, 'maison'); assert.equal(q.details.visitDate, '2027-03-15'); assert.equal(q.details.visitTime, '10:30'); assert.ok(q.details.consentAt);
  });
  await step('11b. contact avec motif: même prospect, pas de doublon, historique complété', async () => {
    await visitor.goto(home); await visitor.locator('[data-mp-open=contact]:visible').first().click(); const d = visitor.getByRole('dialog');
    await fill(d, 'fatou@example.com'); await d.getByLabel('Votre projet').selectOption('Estimation'); await visitor.waitForTimeout(1600);
    await d.getByRole('button', { name: 'Envoyer ma demande' }).click(); await d.getByText('Votre demande a bien été envoyée').waitFor();
    const leads = await rows('select details from leads'); assert.equal(leads.length, 1); assert.equal(leads[0].details.history.length, 2);
    assert.equal((await rows("select 1 from inquiries where kind='Vente / estimation' and details->>'reason'='Estimation'")).length, 1);
  });
  await step('11c. demandes visibles dans Leads, fiche du lead et Demandes; rien chez l’autre agent', async () => {
    const list = await text(agentA, `${BASE}/leads`); assert.match(list, /Fatou Bah/); assert.match(list, /Vitrine/); assert.match(list, /Vente \/ estimation/);
    const [{ id }] = await rows('select id from leads'); const lead = await text(agentA, `${BASE}/leads/${id}`); assert.match(lead, /15\/03\/2027 à 10:30/); assert.match(lead, /Motif : Estimation/);
    assert.match(await text(agentA, `${BASE}/inquiries`), /15\/03\/2027 à 10:30/);
    assert.doesNotMatch(await text(agentB, `${BASE}/leads`), /Fatou/);
  });
  await step('anti-spam: champ piège ignoré, limite de 5 demandes par heure', async () => {
    const send = async (bot) => { await visitor.goto(home); await visitor.locator('[data-mp-open=contact]:visible').first().click(); const d = visitor.getByRole('dialog'); await fill(d, 'spam@example.com'); await d.getByLabel('Votre projet').selectOption('Autre'); if (bot) await visitor.locator('input[name=website]').evaluate((e) => { e.value = 'http://spam'; }); await visitor.waitForTimeout(1600); await d.getByRole('button', { name: 'Envoyer ma demande' }).click(); await d.locator('[role=status],[role=alert]').waitFor(); return d.innerText(); };
    await send(true); assert.equal((await rows("select 1 from leads where email='spam@example.com'")).length, 0);
    for (let i = 0; i < 3; i++) assert.match(await send(), /bien été envoyée/);
    assert.match(await send(), /plusieurs demandes/);
    await api.db.exec('delete from public_form_hits');
  });
  await step('carte de contact (.vcf)', async () => { const r = await visitor.request.get(`${home}/contact`); assert.match(r.headers()['content-type'], /text\/vcard/); assert.match(await r.text(), /FN:Awa Camara Immobilier[\s\S]*TEL;TYPE=CELL,VOICE:\+224620000001/); });

  await step('7. publier un bien le fait apparaître (liste + secteur), le retirer le fait disparaître', async () => {
    await api.db.exec("update properties set status='Actif', published=true where id='brouillon'");
    assert.match(await text(visitor, `${home}?view=properties`), /Bien brouillon/); assert.match(await text(visitor, home), /Taouyah/);
    await api.db.exec("update properties set status='Loué', published=false where id='brouillon'");
    assert.doesNotMatch(await text(visitor, `${home}?view=properties`), /Bien brouillon/); assert.doesNotMatch(await text(visitor, home), /Taouyah/);
  });
  await step('biens à la une choisis, secteur masqué puis réordonné', async () => {
    await agentA.goto(modeles);
    await agentA.locator('.mpe-check', { hasText: 'Terrain' }).click();
    await agentA.locator('.mpe-area', { hasText: 'Nongo' }).getByLabel('Visible').uncheck();
    await agentA.getByRole('button', { name: 'Monter Kindia' }).click();
    await agentA.getByRole('button', { name: 'Publier la micropage' }).click(); await agentA.getByText('Votre micropage est en ligne.').waitFor();
    await visitor.goto(home);
    assert.deepEqual(await visitor.locator('.mp-main .mp-card h3').allInnerTexts(), ['Terrain, Kindia']);
    assert.ok(!(await visitor.locator('.mp-areas').innerText()).includes('Nongo'));
  });
  await step('6. deux agents, même modèle, informations distinctes', async () => {
    await agentB.goto(modeles); await agentB.getByRole('button', { name: 'Publier la micropage' }).click(); await agentB.getByRole('button', { name: 'Confirmer' }).click(); await agentB.getByText('Votre micropage est en ligne.').waitFor();
    const b = await text(visitor, `${BASE}/vitrine/${B}`); assert.match(b, /Bilal Sow/); assert.match(b, /Studio de Bilal/); assert.match(b, /45.000.000 FCFA/); assert.doesNotMatch(b, /Awa|Kipé/);
    assert.doesNotMatch(await text(visitor, home), /Bilal|Almadies/);
  });
  const online = async (kind) => { for (let i = 0; i < 40; i++) { if ((await rows('select site_type from sites where tenant_id=$1', [A]))[0].site_type === kind) return; await visitor.waitForTimeout(200); } throw new Error(`${kind} jamais en ligne`); };
  await step('5. bascule site complet puis micropage sans perte', async () => {
    const snapshot = async () => JSON.stringify([await rows('select website from tenants where id=$1', [A]), await rows('select draft, published from micropages where tenant_id=$1', [A]), await rows('select id, status, published from properties order by id'), await rows('select id, details from leads order by id')]);
    const before = await snapshot();
    await agentA.goto(`${BASE}/website?tab=modeles&type=website`); await agentA.getByRole('button', { name: 'Remettre le site web complet en ligne' }).click(); await online('website');
    await visitor.goto(home); assert.equal(await visitor.locator('.mp').count(), 0);
    for (const q of ['', '?view=properties', '?view=detail&id=villa']) assert.ok(!(await (await visitor.request.get(home + q)).text()).includes('Confidentielle'), 'adresse masquée aussi dans le site complet');
    await agentA.goto(modeles); await agentA.getByRole('button', { name: 'Remettre en ligne' }).click(); await online('micropage');
    await visitor.goto(home); await visitor.locator('.mp').waitFor(); assert.equal(await snapshot(), before);
  });
  await step('Studio et Admin: cinq modèles comme avant; publier dans le Studio remet le site complet en ligne et garde la micropage', async () => {
    const studio = await (await agentA.request.get(`${BASE}/api/website/studio`)).json(); assert.equal(studio.models.length, 5);
    const v = studio.models.find((m) => m.versions[0].layout === 'minimal');
    const r = await agentA.request.post(`${BASE}/api/website/studio`, { data: { action: 'publish', draft: { model: v.id, version: { number: v.versions[0].number }, title: 'Awa Camara' } } }); assert.equal(r.status(), 200, await r.text());
    await online('website'); await visitor.goto(home); assert.equal(await visitor.locator('.mp').count(), 0);
    assert.equal((await rows('select 1 from micropages where tenant_id=$1 and published is not null', [A])).length, 1);
    await agentA.goto(modeles); await agentA.getByRole('button', { name: 'Remettre en ligne' }).click(); await online('micropage');
    await api.db.query("insert into platform_members(user_id, role) values ($1,'superadmin')", [ownerB]);
    const admin = await agentB.request.get(`${BASE}/api/admin/templates`); const body = await admin.text(); assert.equal(admin.status(), 200, body); assert.ok(body.includes('Prestige') && !body.includes('micropage-'), body.slice(0, 200));
    await api.db.query('delete from platform_members where user_id=$1', [ownerB]);
  });
  await step('anglais: micropage, liste, secteur, fiche, formulaires', async () => {
    for (const view of ['', '?view=properties', '?view=properties&secteur=kindia', '?view=properties&lieu=zzz', '?view=properties&equip=piscine&page=1', '?view=detail&id=maison', '?view=detail&id=x']) { await english.goto(home + view); await english.locator('.mp[lang=en]').waitFor(); assert.deepEqual(await leftovers(english), [], view); }
    assert.match(await text(english, `${home}?view=properties`), /2,583 SQ FT/); assert.match(await text(english, `${home}?view=properties&secteur=kindia`), /Properties in Kindia[\s\S]*8,611 SQ FT/);
    await api.db.exec('delete from public_form_hits');
    await english.goto(`${home}?view=detail&id=maison`); await english.getByRole('link', { name: 'Schedule a visit' }).first().click(); let d = english.getByRole('dialog'); assert.deepEqual(await leftovers(english), []); await d.getByRole('button', { name: 'Close' }).click();
    await english.locator('[data-mp-open=contact]:visible').first().click(); d = english.getByRole('dialog');
    await d.getByLabel('Your project').selectOption({ label: 'Valuation' }); await d.getByLabel('Name').fill('John'); await d.getByLabel('Email').fill('john@example.com'); await d.getByLabel('Phone').fill('+1 555 010 0100'); await d.getByLabel('Message').fill('Hello'); await d.getByRole('checkbox').check(); await english.waitForTimeout(1600);
    await d.getByRole('button', { name: 'Send my request' }).click(); await d.getByText('Your request has been sent').waitFor();
    assert.equal((await rows("select 1 from inquiries where kind='Vente / estimation' and details->>'reason'='Estimation' and message='Hello'")).length, 1, 'le CRM garde les valeurs françaises');
  });
  await step('un agent ne peut pas modifier la micropage d’un autre', async () => {
    const token = await (await fetch(`${API}/auth/v1/token?grant_type=password`, { method: 'POST', body: JSON.stringify({ email: 'bilal@example.com', password: 'Motdepasse1!' }) })).json();
    for (const [fn, body] of [['haven_save_micropage', { target: A, content: { name: 'pirate' } }], ['haven_set_site_type', { target: A, kind: 'website' }], ['haven_publish_micropage', { target: A, model: 'micropage-carnet' }]]) assert.equal((await fetch(`${API}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: PUBLIC_KEY, authorization: `Bearer ${token.access_token}` }, body: JSON.stringify(body) })).status, 403, fn);
    const seen = await (await fetch(`${API}/rest/v1/micropages?select=tenant_id`, { headers: { apikey: PUBLIC_KEY, authorization: `Bearer ${token.access_token}` } })).json(); assert.deepEqual(seen, [{ tenant_id: B }]);
  });

  await step('fiche du CRM: titre, quartier, position par recherche, mode secteur', async () => {
    await agentA.goto(`${BASE}/properties/maison/edit`);
    await agentA.getByLabel('Titre de l’annonce').fill('Maison rénovée'); await agentA.getByLabel('Ce que voit le visiteur').selectOption('area');
    await agentA.getByRole('button', { name: 'Rechercher le secteur' }).click(); await agentA.getByText('Vérifiez le centre du secteur.').waitFor();
    assert.ok(!api.geocoded[0].q.includes('rue publique')); assert.ok(!/haven|@/i.test(api.geocoded[0].agent));
    await agentA.locator('.maplibregl-canvas').waitFor(); await agentA.screenshot({ path: `${out}/crm-bien.png`, fullPage: true });
    await agentA.locator('button[type=submit][form]').click(); await agentA.waitForURL((u) => !u.pathname.endsWith('/edit'));
    const [p] = await rows("select title, location_mode, latitude, area_latitude from properties where id='maison'"); assert.deepEqual(p, { title: 'Maison rénovée', location_mode: 'area', latitude: 9.6, area_latitude: 9.6 });
    assert.equal((await sharp(api.files.get(`haven-media/${A}/properties/maison/1.jpg`).bytes).metadata()).exif, undefined);
    assert.ok(!(await (await visitor.request.get(`${home}?view=detail&id=maison`)).text()).includes('maison rue publique'));
  });
  await step('création d’un bien Villa avec les nouveaux champs', async () => {
    await agentA.goto(`${BASE}/properties/new`);
    await agentA.locator('[name=title]').fill('Villa neuve'); await agentA.locator('[name=address]').fill('5 rue Neuve'); await agentA.locator('[name=city]').fill('Conakry'); await agentA.locator('[name=type]').selectOption('Villa'); await agentA.locator('[name=price]').fill('1000'); await agentA.locator('[name=rooms]').fill('7'); await agentA.getByLabel('Piscine').check(); await agentA.getByLabel('Plain-pied').check(); await agentA.screenshot({ path: `${out}/crm-nouveau-bien.png`, fullPage: true });
    await agentA.locator('form button[type=submit]').last().click();
    for (let i = 0; i < 30 && !(await rows("select 1 from properties where title='Villa neuve'")).length; i++) await agentA.waitForTimeout(200);
    assert.deepEqual((await rows("select type, rooms, location_mode, features from properties where title='Villa neuve'"))[0], { type: 'Villa', rooms: 7, location_mode: 'exact', features: ['piscine', 'plain-pied'] });
    assert.deepEqual((await rows("select latitude, area_latitude from properties where title='Villa neuve'"))[0], { latitude: null, area_latitude: 9.6 }); assert.equal(api.geocoded.at(-1).q, 'Conakry'); assert.ok(!api.geocoded.some((g) => /rue/i.test(g.q)), 'adresse jamais envoyée');
    const [{ id }] = await rows("select id from properties where title='Villa neuve'"); assert.match(await text(agentA, `${BASE}/properties/${id}`), /Piscine, Plain-pied/);
    await agentA.goto(`${BASE}/properties/${id}/edit`); assert.equal(await agentA.getByLabel('Piscine').isChecked(), true); await agentA.getByLabel('Piscine').uncheck(); await agentA.locator('button[type=submit][form]').click(); await agentA.waitForURL((u) => !u.pathname.endsWith('/edit'));
    assert.deepEqual((await rows('select features from properties where id=$1', [id]))[0].features, ['plain-pied']);
  });

  await agentA.goto(modeles); await agentA.locator('.mpe-check', { hasText: 'Terrain' }).click(); await agentA.locator('.mpe-area', { hasText: 'Nongo' }).getByLabel('Visible').check(); await save(agentA);
  const albumsOnline = async () => { await visitor.goto(home); return visitor.locator('.mp-key-name').allInnerTexts(); };
  const publishNow = async () => { await agentA.getByRole('button', { name: 'Publier la micropage' }).click(); const sure = agentA.getByRole('button', { name: 'Confirmer' }); if (await sure.isVisible()) await sure.click(); };
  const handoverFiles = () => [...api.files.keys()].filter((key) => key.includes('/micropage/remises/'));
  const album = (name) => agentA.getByRole('group', { name, exact: true });
  await step('remises de clés: album créé par l’agent, accord obligatoire, publication', async () => {
    assert.deepEqual(await albumsOnline(), []); assert.equal(await visitor.locator('.mp-keys').count(), 0);
    await agentA.setViewportSize({ width: 1440, height: 900 }); await agentA.goto(modeles);
    const shot = async (color, name) => ({ name, mimeType: 'image/jpeg', buffer: await gps(color) });
    await agentA.getByRole('button', { name: 'Nouvel album' }).click(); await agentA.getByLabel('Légende de l’album').fill('Famille Martin - Columbus');
    const files = []; for (const color of ['#aa3322', '#22aa33', '#2233aa']) files.push(await shot(color, color + '.jpg'));
    await album('Famille Martin - Columbus').locator('input[type=file]').setInputFiles(files); await agentA.getByText('3 / 10 photos').waitFor(); await agentA.locator('.mpe-photos img').nth(2).waitFor();
    assert.equal(handoverFiles().length, 6);
    for (const key of handoverFiles()) { const meta = await sharp(api.files.get(key).bytes).metadata(); assert.equal(meta.exif, undefined); assert.equal(meta.format, 'webp'); assert.ok(meta.width <= (key.endsWith('-s.webp') ? 800 : 2000)); }
    await publishNow(); await agentA.getByText('confirmez l’accord des personnes').waitFor(); assert.deepEqual(await albumsOnline(), []);
    await agentA.goto(home + '?apercu=micropage'); assert.equal(await agentA.locator('.mp-key').count(), 1); await agentA.goto(modeles);
    await album('Famille Martin - Columbus').getByLabel(/J’ai l’accord/).check(); await publishNow(); await agentA.getByText('Votre micropage est en ligne.').waitFor(); await agentA.locator('.mpe-album').first().screenshot({ path: `${out}/remises-crm.png` });
    assert.deepEqual(await albumsOnline(), ['Famille Martin - Columbus']);
    assert.ok(await visitor.evaluate(() => { const [a, b] = ['.mp-areas', '.mp-keys'].map((s) => document.querySelector(s).getBoundingClientRect().top); return a < b && document.querySelector('.mp-areas').closest('section').nextElementSibling.matches('.mp-keys'); }), 'juste après les secteurs');
  });
  await step('remises de clés: photos en grand, flèches, clavier, légende, zoom, retour', async () => {
    await visitor.goto(home); await visitor.getByRole('button', { name: /Famille Martin/ }).click(); const view = visitor.locator('dialog.mp-view'); await view.waitFor();
    await view.getByText('1 / 3').waitFor(); assert.equal(await view.locator('.mp-view-caption').innerText(), 'Famille Martin - Columbus'); const first = await view.locator('img').getAttribute('src');
    await visitor.screenshot({ path: `${out}/remises-grand.png` }); await view.getByRole('button', { name: 'Image suivante' }).click(); await view.getByText('2 / 3').waitFor(); assert.notEqual(await view.locator('img').getAttribute('src'), first);
    await visitor.keyboard.press('ArrowRight'); await view.getByText('3 / 3').waitFor(); await visitor.keyboard.press('ArrowRight'); await view.getByText('1 / 3').waitFor(); await view.getByRole('button', { name: 'Zoomer', exact: true }).click(); await view.locator('[data-zoomed]').waitFor();
    await visitor.keyboard.press('Escape'); await view.waitFor({ state: 'detached' }); assert.match(await visitor.evaluate(() => document.activeElement.innerText), /Famille Martin/);
  });
  await step('remises de clés: couverture, masquer, supprimer, photos effacées', async () => {
    const cover = () => rows("select published->'handovers'->0->'photos' as p from micropages where tenant_id=$1", [A]).then(([r]) => r.p); const before = await cover();
    await agentA.goto(modeles); const martin = album('Famille Martin - Columbus'); await martin.getByRole('button', { name: 'Choisir la photo 3 comme couverture' }).click(); await martin.getByRole('button', { name: 'Retirer la photo 2' }).click(); await save(agentA);
    assert.equal(handoverFiles().length, 6, 'encore en ligne: rien n’est effacé'); assert.deepEqual(await cover(), before);
    await publishNow(); await agentA.getByText('Votre micropage est en ligne.').waitFor(); assert.deepEqual(await cover(), [before[2], before[1]]); assert.equal(handoverFiles().length, 4);
    await martin.getByLabel('Visible').uncheck(); await publishNow(); await agentA.getByText('Votre micropage est en ligne.').waitFor(); assert.deepEqual(await albumsOnline(), []);
    const direct = await (await fetch(`${API}/rest/v1/rpc/haven_public_micropage`, { method: 'POST', headers: { apikey: PUBLIC_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ target: A }) })).text(); assert.ok(direct.includes('Awa Camara') && !direct.includes('Martin'));
    await martin.getByRole('button', { name: 'Supprimer l’album' }).click(); await publishNow(); await agentA.getByText('Votre micropage est en ligne.').waitFor(); assert.equal(handoverFiles().length, 0);
  });
  await step('remises de clés: photo d’un autre agent refusée, isolation', async () => {
    const id = '99999999-9999-4999-8999-999999999999'; api.files.set(`haven-media/${B}/micropage/remises/${id}.webp`, { bytes: await gps('#000'), mime: 'image/webp', id, created: '2026-12-01' });
    const [{ draft }] = await rows('select draft from micropages where tenant_id=$1', [A]);
    await rows('update micropages set draft=$2 where tenant_id=$1', [A, { ...draft, handovers: [{ id: 'x', caption: 'Volée', consent: true, photos: [`${B}/micropage/remises/${id}.webp`, `${A}/properties/villa/1.jpg`] }] }]);
    await agentA.goto(home + '?apercu=micropage'); assert.equal(await agentA.locator('.mp-key').count(), 0); await agentA.goto(modeles); await save(agentA); assert.equal(handoverFiles().length, 1, 'fichier de l’autre agent intact');
    api.files.delete(`haven-media/${B}/micropage/remises/${id}.webp`);
  });
  await step('remises de clés: 7 albums, 4 visibles sur ordinateur, défilement et flèches, 5 modèles', async () => {
    const names = ['Thomas & Sarah - Columbus', 'Famille Martin - Columbus', 'Aminata - Dublin', 'Les Ouédraogo-Vandenbroucke, première maison - Westerville', 'Karim & Julie - Powell', 'Famille Barry - Hilliard', 'Emma - Gahanna'], colors = ['#c98d5b', '#5b8dc9', '#7fae6a', '#a98bc2', '#c2a94f', '#5fa7a0', '#b86d6d'];
    const handovers = []; for (const [i, caption] of names.entries()) { const id = `00000000-0000-4000-8000-00000000000${i}`, path = `${A}/micropage/remises/${id}.webp`; for (const p of [path, path.replace('.webp', '-s.webp')]) api.files.set(`haven-media/${p}`, { bytes: await gps(colors[i]), mime: 'image/jpeg', id: p, created: '2026-12-01' }); handovers.push({ id: `a${i}`, caption, consent: true, hidden: false, photos: [path] }); }
    await rows("update micropages set draft = jsonb_set(draft, '{handovers}', $2::jsonb) where tenant_id=$1", [A, JSON.stringify(handovers)]);
    for (const model of MODELS) for (const width of [1920, 1440, 1100, 1040, 820, 390, 360]) {
      await agentA.setViewportSize({ width, height: 900 }); await agentA.goto(`${home}?apercu=micropage&modele=${model}`); const keys = agentA.locator('.mp-keys'); await keys.getByRole('button', { name: 'Albums suivants' }).waitFor(); await keys.scrollIntoViewIfNeeded();
      const shown = () => keys.locator('.mp-keys-row').evaluate((row) => { const box = row.getBoundingClientRect(); return [...row.children].map((e) => e.getBoundingClientRect()).filter((r) => r.left >= box.left - 2 && r.right <= box.right + 2).length; });
      const n = await shown(); assert.ok(width >= 1100 ? n === 4 : width >= 1040 ? n === 3 : n >= 1 && n <= 3, `${model} ${width}: ${n} albums`);
      if ([1440, 390].includes(width)) await keys.screenshot({ path: `${out}/remises-${model}-${width}.png` });
      const next = keys.getByRole('button', { name: 'Albums suivants' }); assert.equal(await keys.getByRole('button', { name: 'Albums précédents' }).getAttribute('aria-disabled'), 'true');
      for (let i = 0; i < 8 && (await next.getAttribute('aria-disabled')) !== 'true'; i++) { await next.click(); await agentA.waitForTimeout(700); } assert.equal(await next.getAttribute('aria-disabled'), 'true', `${model} ${width}: fin atteinte`);
      const size = await agentA.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert.ok(size[0] <= size[1], `${model} ${width}`);
    }
    const orders = new Set(); for (let i = 0; i < 6; i++) { await agentA.goto(`${home}?apercu=micropage`); const seen = await agentA.locator('.mp-key-name').allInnerTexts(); assert.deepEqual([...seen].sort(), [...names].sort()); orders.add(seen.join()); } assert.ok(orders.size > 1, 'ordre différent selon les visites');
    await english.goto(home); // the public version has no album
    assert.equal(await english.locator('.mp-keys').count(), 0);
  });
  await step('avis: un seul à la fois, défilement automatique, pause, flèches, points, doigt, 5 modèles', async () => {
    const [{ draft }] = await rows('select draft from micropages where tenant_id=$1', [A]);
    const testimonials = [{ text: 'Très bien accompagnés.', author: 'Alpha', role: 'Acheteur', rating: 4 }, { text: 'Merci pour votre patience. '.repeat(15).trim(), author: 'Marly', role: 'Conakry', rating: 5 }, { text: 'Je recommande.', author: 'Sékou', role: '', rating: 0 }];
    const put = (list) => rows('update micropages set draft=$2 where tenant_id=$1', [A, { ...draft, testimonials: list }]); await put(testimonials);
    const one = async (page) => page.locator('.mp-quote').evaluateAll((all) => all.filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => e.querySelector('figcaption').textContent.split(',')[0]));
    for (const model of MODELS) for (const width of [1440, 390]) {
      await agentA.setViewportSize({ width, height: 900 }); await agentA.goto(`${home}?apercu=micropage&modele=${model}`); const box = agentA.locator('.mp-quotes'); await box.scrollIntoViewIfNeeded();
      assert.deepEqual(await one(agentA), ['Alpha']); await agentA.mouse.move(2, 2); const tall = (await box.boundingBox()).height; if (width === 1440 || model === 'carnet') await box.screenshot({ path: `${out}/avis-${model}-${width}.png` });
      await box.getByRole('button', { name: 'Avis suivant' }).click(); await agentA.waitForTimeout(800); assert.deepEqual(await one(agentA), ['Marly']); assert.equal((await box.boundingBox()).height, tall, 'hauteur stable'); await box.screenshot({ path: `${out}/avis-${model}-${width}-long.png` });
      await box.getByRole('button', { name: 'Afficher l’avis 3' }).click(); await agentA.waitForTimeout(800); assert.deepEqual(await one(agentA), ['Sékou']); await box.getByRole('button', { name: 'Avis suivant' }).click(); await agentA.waitForTimeout(800); assert.deepEqual(await one(agentA), ['Alpha']);
      const size = await agentA.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert.ok(size[0] <= size[1], `${model} ${width}`);
    }
    await agentA.emulateMedia({ reducedMotion: 'no-preference' }); await agentA.setViewportSize({ width: 1440, height: 900 }); await agentA.goto(`${home}?apercu=micropage`); const box = agentA.locator('.mp-quotes'); await box.scrollIntoViewIfNeeded(); await agentA.mouse.move(2, 2);
    await agentA.waitForTimeout(6500); assert.deepEqual(await one(agentA), ['Marly'], 'défilement automatique');
    await box.locator('.is-now').hover(); await agentA.waitForTimeout(15500); assert.deepEqual(await one(agentA), ['Marly'], 'arrêté pendant la lecture');
    await box.getByRole('button', { name: 'Avis suivant' }).click(); await box.getByRole('button', { name: 'Arrêter le défilement' }).click(); await agentA.mouse.move(2, 2); await agentA.waitForTimeout(6500); assert.deepEqual(await one(agentA), ['Sékou'], 'pause');
    await box.getByRole('button', { name: 'Reprendre le défilement' }).click(); await agentA.mouse.move(2, 2); await agentA.waitForTimeout(6500); assert.deepEqual(await one(agentA), ['Alpha'], 'reprise');
    await agentA.emulateMedia({ reducedMotion: 'reduce' }); await agentA.reload(); await box.scrollIntoViewIfNeeded(); await agentA.waitForTimeout(6500); assert.deepEqual(await one(agentA), ['Marly'], 'mouvement réduit: change aussi'); assert.equal(await agentA.locator('.mp-quotes-view .is-now').evaluate((e) => getComputedStyle(e).animationName), 'mp-fade');
    await agentA.locator('.mp-quotes-view').evaluate((e) => { const send = (type, x) => e.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', clientX: x, clientY: 200 })); send('pointerdown', 300); send('pointerup', 180); }); await agentA.waitForTimeout(800); assert.deepEqual(await one(agentA), ['Sékou'], 'glissement du doigt');
    await put(testimonials.slice(0, 1)); await agentA.reload(); assert.deepEqual(await one(agentA), ['Alpha']); assert.equal(await agentA.locator('.mp-quotes-nav').count(), 0);
    await put(draft.testimonials);
  });
  await step('bouton « Aller à l’accueil » en haut à droite des autres pages, pas sur l’accueil', async () => {
    for (const model of MODELS) for (const width of [1440, 390]) for (const view of ['&view=properties', '&view=detail&id=villa', '&view=detail&id=inconnu']) {
      await agentA.setViewportSize({ width, height: 900 }); await agentA.goto(`${home}?apercu=micropage&modele=${model}${view}`); const button = agentA.getByRole('link', { name: 'Aller à l’accueil' }); const b = await button.boundingBox(); const page = await agentA.locator('.mp-phead, .mp-back').first().boundingBox();
      assert.ok(b.y < 120 && Math.abs(b.x + b.width - page.x - page.width) < 2 && b.height >= 44, `${model} ${width} ${view}`);
      if (view.includes('properties')) { const bar = agentA.locator('.mp-phead'); assert.ok(!(await bar.innerText()).includes('Awa Camara'), `nom retiré ${model} ${width}`); const h = await bar.locator('h1').boundingBox(); assert.ok(b.y < h.y + h.height && h.y < b.y + b.height, `même ligne que le titre ${model} ${width}`); await agentA.screenshot({ path: `${out}/accueil-${model}-${width}.png`, clip: { x: 0, y: 0, width, height: 230 } }); }
      await button.click(); await agentA.waitForURL((url) => !url.searchParams.has('view')); assert.equal(await agentA.getByRole('link', { name: 'Aller à l’accueil' }).count(), 0);
    }
  });
  await step('12. cinq modèles × mobile, tablette, ordinateur: aucun débordement', async () => {
    for (const model of MODELS) for (const width of [360, 390, 820, 1440]) for (const view of ['', '&view=properties', '&view=detail&id=villa']) {
      await agentA.setViewportSize({ width, height: 900 }); await agentA.goto(`${home}?apercu=micropage&modele=${model}${view}`); await agentA.locator(`.mp[data-model=${model}]`).waitFor(); await agentA.evaluate(() => document.fonts.ready);
      const size = await agentA.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert.ok(size[0] <= size[1], `${model} ${width} ${view}: ${size}`);
      const wide = await agentA.evaluate(() => [...document.querySelectorAll('.mp h1,.mp h2,.mp h3,.mp-big,.mp-btn')].filter((e) => e.offsetParent && (e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth) && !e.closest('.mp-reel')).map((e) => e.innerText)); assert.deepEqual(wide, [], `${model} ${width} ${view}`);
      if (view.includes('detail') && width !== 360) { await agentA.locator('.mp-map').scrollIntoViewIfNeeded(); await agentA.locator('.maplibregl-canvas').waitFor(); await agentA.waitForTimeout(500); await agentA.evaluate(() => scrollTo(0, 0)); }
      if (width !== 360) await agentA.screenshot({ path: `${out}/${model}-${width}${view.includes('detail') ? '-fiche' : view ? '-liste' : ''}.png`, fullPage: true });
    }
  });
  await step('pages de liste: 3, 2 et 1 colonnes; barre mobile sur les 5 modèles', async () => {
    for (const model of MODELS) for (const [width, columns] of [[1440, 3], [820, 2], [390, 1]]) {
      await agentA.setViewportSize({ width, height: 900 });
      for (const q of ['&view=properties', '&view=properties&secteur=kindia']) { await agentA.goto(`${home}?apercu=micropage&modele=${model}${q}`); assert.equal((await agentA.locator('.mp-page .mp-list').evaluate((e) => getComputedStyle(e).gridTemplateColumns)).split(' ').length, columns, `${model} ${width} ${q}`); }
      if (width === 1440) await agentA.screenshot({ path: `${out}/secteur-${model}.png` });
      await agentA.goto(`${home}?apercu=micropage&modele=${model}`); const bar = agentA.locator('.mp-bar');
      assert.equal(await bar.isVisible(), width < 1040, `${model} ${width}`);
      if (width === 390) { assert.deepEqual(await bar.locator('a').allInnerTexts(), ['Appeler', 'WhatsApp', 'Visite']); await agentA.screenshot({ path: `${out}/barre-${model}.png` }); await agentA.evaluate(() => scrollTo(0, 1e6)); const [foot, b] = [await agentA.locator('.mp-foot').boundingBox(), await bar.boundingBox()]; assert.ok(foot.y + foot.height <= b.y, 'la barre ne cache pas le bas de page'); await bar.getByText('Visite').click(); await agentA.getByRole('dialog').waitFor(); }
    }
  });
  await step('Riviera et Mosaïque: 1 à 8 biens à la une sans trou, contacts complets, contenu minimal', async () => {
    const [{ draft }] = await rows('select draft from micropages where tenant_id=$1', [A]);
    for (let i = 1; i <= 8; i++) await add(A, `une${i}`, { title: `Bien ${i}`, neighborhood: `Quartier ${i}` });
    for (const model of ['riviera', 'mosaique']) {
      for (let n = 1; n <= 8; n++) {
        await rows("update micropages set draft = jsonb_set(draft, '{featured}', $2::jsonb) where tenant_id=$1", [A, JSON.stringify(Array.from({ length: n }, (_, i) => `une${i + 1}`))]);
        for (const width of [390, 820, 1100, 1440]) {
          await agentA.setViewportSize({ width, height: 900 }); await agentA.goto(`${home}?apercu=micropage&modele=${model}`);
          assert.equal(await agentA.locator('.mp-list .mp-card').count(), n);
          const size = await agentA.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert.ok(size[0] <= size[1], `${model} ${n} ${width}`);
          if (model === 'mosaique' && width !== 390) assert.ok(await agentA.locator('.mp-list').evaluate((e) => { const box = e.getBoundingClientRect(), rows = {}; for (const c of e.children) { const r = c.getBoundingClientRect(); rows[Math.round(r.top)] = Math.max(rows[Math.round(r.top)] ?? 0, r.right); } return Object.values(rows).every((right) => Math.abs(right - box.right) < 2); }), `rangées pleines: ${n} biens, ${width}`);
        }
      }
      const actions = await agentA.locator('.mp-id a:visible').allInnerTexts(); for (const label of ['Voir tous les biens disponibles', 'Programmer une visite', 'Me contacter', 'Appeler', 'WhatsApp', 'Enregistrer mon contact']) assert.equal(actions.filter((x) => x.trim() === label).length, 1, `${model}: ${label}`);
      await agentA.setViewportSize({ width: 390, height: 844 }); const all = (await agentA.locator('.mp a:visible').allInnerTexts()).map((x) => x.trim()); for (const label of ['Programmer une visite', 'Me contacter', 'Enregistrer mon contact', 'Appeler', 'Visite']) assert.equal(all.filter((x) => x === label).length, 1, `${model} mobile: ${label}`);
      await rows("update micropages set draft = draft || $2::jsonb where tenant_id=$1", [A, JSON.stringify({ name: 'Cabinet Immobilier Internationalement-Reconnu de Conakry', intro: '', photo: '', phone: '', whatsapp: '', figure: { value: '', label: '' }, testimonials: [] })]);
      for (const width of [360, 820, 1440]) {
        await agentA.setViewportSize({ width, height: 900 }); await agentA.goto(`${home}?apercu=micropage&modele=${model}`); await agentA.evaluate(() => document.fonts.ready);
        const size = await agentA.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert.ok(size[0] <= size[1]); assert.ok(await agentA.locator('.mp h1').evaluate((e) => e.scrollWidth <= e.clientWidth + 1), 'nom long'); assert.equal(await agentA.locator('.mp-pair').count(), 0);
        await agentA.screenshot({ path: `${out}/${model}-${width}-minimal.png`, fullPage: true });
      }
      await rows('update micropages set draft=$2 where tenant_id=$1', [A, draft]);
    }
    await rows("delete from properties where tenant_id=$1 and id like 'une%'", [A]);
  });
  await step('fiche: photo en plein écran, zoom, déplacement, navigation, fermeture (5 modèles, souris et clavier)', async () => {
    const extra = await sharp({ create: { width: 350, height: 600, channels: 3, background: '#9a6bb0' } }).jpeg().toBuffer();
    for (const n of [2, 3]) api.files.set(`haven-media/${A}/properties/villa/${n}.jpg`, { bytes: extra, mime: 'image/jpeg', id: `villa${n}`, created: '2026-12-01' });
    await agentA.setViewportSize({ width: 1440, height: 900 });
    for (const model of MODELS) {
      await agentA.goto(`${home}?apercu=micropage&modele=${model}&view=detail&id=villa`);
      const d = agentA.locator('.mp-view'), img = d.locator('img'), scale = () => img.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a), x = () => img.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).e);
      const opener = agentA.getByRole('button', { name: 'Agrandir la photo' });
      await opener.click(); await d.waitFor(); await img.evaluate((e) => e.decode());
      const b = await img.boundingBox(); assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= 1440 && b.y + b.height <= 900, 'photo entière'); assert.ok(Math.abs(b.width / b.height - 1400 / 900) < 0.01, 'sans recadrage');
      await agentA.screenshot({ path: `${out}/photo-${model}.png` });
      await d.getByRole('button', { name: 'Zoomer', exact: true }).click(); assert.equal(await scale(), 1.5);
      await d.getByRole('button', { name: 'Dézoomer' }).click(); assert.equal(await scale(), 1);
      await agentA.mouse.move(900, 500); await agentA.mouse.wheel(0, -400); await agentA.waitForFunction(() => new DOMMatrix(getComputedStyle(document.querySelector('.mp-view img')).transform).a > 2);
      await agentA.mouse.wheel(0, 3000); await agentA.waitForFunction(() => new DOMMatrix(getComputedStyle(document.querySelector('.mp-view img')).transform).a === 1);
      await agentA.mouse.dblclick(720, 450); assert.equal(await scale(), 2.5);
      const from = await x(); await agentA.mouse.down(); await agentA.mouse.move(620, 450, { steps: 4 }); await agentA.mouse.up(); assert.ok(Math.abs(await x() - from + 100) < 1, 'déplacement'); assert.ok(await d.isVisible());
      await agentA.mouse.down(); await agentA.mouse.move(-9000, 450, { steps: 4 }); await agentA.mouse.up(); const far = await img.boundingBox(); assert.ok(far.x + far.width >= 1439, 'la photo ne quitte pas l’écran');
      await d.getByRole('button', { name: 'Image suivante' }).click(); await d.getByText('2 / 3').waitFor(); assert.equal(await scale(), 1); await img.evaluate((e) => e.decode()); await agentA.waitForFunction(() => Math.abs(document.querySelector('.mp-view img').offsetHeight - 900) < 2 && Math.abs(document.querySelector('.mp-view img').offsetWidth - 525) < 2);
      await agentA.keyboard.press('ArrowRight'); await d.getByText('3 / 3').waitFor(); await agentA.keyboard.press('ArrowRight'); await d.getByText('1 / 3').waitFor(); await agentA.keyboard.press('ArrowLeft'); await d.getByText('3 / 3').waitFor();
      await agentA.keyboard.press('Escape'); await d.waitFor({ state: 'detached' }); assert.ok(agentA.url().includes('id=villa')); assert.ok(await opener.evaluate((e) => e === document.activeElement), 'le focus revient sur la photo');
      assert.equal(await agentA.locator('.mp-shots [aria-pressed=true]').getAttribute('aria-label'), 'Afficher la photo 3');
      await opener.click(); await img.evaluate((e) => e.decode()); await agentA.mouse.click(200, 450); await d.waitFor({ state: 'detached' });
      await opener.click(); await d.getByRole('button', { name: 'Fermer' }).click(); await d.waitFor({ state: 'detached' });
    }
  });
  await step('fiche: photo sur mobile, pincer, toucher deux fois, glisser', async () => {
    const phone = await session({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'en-US' });
    await phone.goto(`${home}?view=detail&id=villa`); await phone.getByRole('button', { name: 'Enlarge the photo' }).tap();
    const d = phone.locator('.mp-view'), img = d.locator('img'); await d.waitFor(); await img.evaluate((e) => e.decode());
    assert.deepEqual(await d.getByRole('button').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label'))), ['Zoom out', 'Zoom in', 'Close', 'Previous image', 'Next image']);
    const cdp = await phone.context().newCDPSession(phone), scale = () => img.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
    const touch = async (...frames) => { for (const [i, f] of frames.entries()) { await cdp.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: f.map(([x, y], id) => ({ x, y, id })) }); await phone.waitForTimeout(30); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await phone.waitForTimeout(100); };
    await phone.screenshot({ path: `${out}/photo-mobile.png` });
    await touch([[170, 420], [220, 420]], [[145, 420], [245, 420]], [[120, 420], [270, 420]]); assert.ok(Math.abs(await scale() - 3) < 0.2, `pincer: ${await scale()}`); assert.equal(await phone.evaluate(() => visualViewport.scale), 1);
    await phone.screenshot({ path: `${out}/photo-mobile-zoom.png` });
    await touch([[300, 420]], [[200, 420]], [[100, 420]]); await d.getByText('1 / 3').waitFor();
    await phone.waitForTimeout(400); await phone.touchscreen.tap(195, 420); await phone.touchscreen.tap(195, 420); await phone.waitForTimeout(100); assert.equal(await scale(), 1);
    await touch([[300, 420]], [[200, 420]], [[100, 420]]); await d.getByText('2 / 3').waitFor(); await touch([[100, 420]], [[200, 420]], [[300, 420]]); await d.getByText('1 / 3').waitFor();
    await phone.touchscreen.tap(195, 760); await d.waitFor({ state: 'detached' }); assert.ok(phone.url().includes('id=villa')); await phone.context().close();
    await visitor.goto(`${home}?view=detail&id=appart`); assert.equal(await visitor.locator('.mp-enlarge').count(), 0, 'pas de zoom sur l’image de remplacement');
  });
  await step('palette du site: aperçu avant enregistrement, puis visible en ligne sans publier les textes', async () => {
    await agentA.setViewportSize({ width: 1440, height: 1000 }); await agentA.goto(modeles);
    const [before] = await rows('select draft, published from micropages where tenant_id=$1', [A]); assert.ok(!before.published.theme?.palette);
    const card = agentA.locator('.card', { has: agentA.getByRole('heading', { name: 'Palette du site' }) }).last(), frame = agentA.frameLocator('.mpe-frame iframe'), main = (page) => page.locator('.mp').evaluate((e) => getComputedStyle(e).getPropertyValue('--main').trim());
    assert.deepEqual(await agentA.locator('.mpe-form .card h2').allInnerTexts().then((all) => all.slice(-2)), ['Témoignages', 'Palette du site']);
    assert.equal(await card.locator('input[name=mpe-palette]').count(), 12); assert.equal(await card.locator('input[name=mpe-font]').count(), theming.FONTS.length + 1);
    await frame.locator('.mp').waitFor(); const [origin, model] = [await main(frame), await frame.locator('.mp').getAttribute('data-model')];
    await agentA.getByLabel('Introduction').fill('Texte pas encore publié.');
    await card.getByText('Lagon', { exact: true }).click(); await card.getByText('Lora', { exact: true }).click();
    const expected = theming.colorVars(model, theming.PALETTES.find((p) => p.id === 'lagon'));
    assert.equal(await main(frame), expected['--main']); assert.match(await frame.locator('.mp h1').evaluate((e) => getComputedStyle(e).fontFamily), /Lora/);
    await card.getByText('votre site n’a pas encore changé').waitFor(); await visitor.goto(home); assert.equal(await main(visitor), origin); assert.deepEqual((await rows('select draft, published from micropages where tenant_id=$1', [A]))[0], before);
    await card.getByRole('button', { name: 'Annuler' }).click(); assert.equal(await main(frame), origin);
    await card.getByText('Lagon', { exact: true }).click(); await card.getByText('Lora', { exact: true }).click(); await agentA.screenshot({ path: `${out}/crm-palette.png` });
    await card.getByRole('button', { name: 'Enregistrer la palette' }).click(); await card.getByText('Elle est visible sur votre site.').waitFor();
    await visitor.goto(home); assert.equal(await main(visitor), expected['--main']); assert.match(await visitor.locator('.mp h1').evaluate((e) => getComputedStyle(e).fontFamily), /Lora/);
    assert.ok(!(await visitor.locator('body').innerText()).includes('pas encore publié')); assert.equal(await agentA.getByLabel('Introduction').inputValue(), 'Texte pas encore publié.');
    const code = card.getByLabel('Couleur principale', { exact: true }); await code.fill('#12'); assert.equal(await code.getAttribute('aria-invalid'), 'true'); await code.fill('7a1fa2'); assert.ok(await card.getByRole('radio', { name: /Ma palette/ }).isChecked());
    await card.getByRole('button', { name: 'Enregistrer la palette' }).click(); await card.getByText('Elle est visible sur votre site.').waitFor();
    assert.deepEqual((await rows('select published from micropages where tenant_id=$1', [A]))[0].published.theme, { palette: 'custom', primary: '#7a1fa2', secondary: '#dcf2f0', accent: '#ff8a70', font: 'lora' });
    await agentA.reload(); assert.ok(await card.getByRole('radio', { name: /Ma palette/ }).isChecked());
    await card.getByText('Couleurs du modèle').click(); await card.getByText('Police du modèle').click(); await card.getByRole('button', { name: 'Enregistrer la palette' }).click(); await card.getByText('Elle est visible sur votre site.').waitFor();
    await visitor.goto(home); assert.equal(await main(visitor), origin); assert.equal(await visitor.locator('.mp').getAttribute('style'), null);
  });
  await step('10 ambiances et 12 polices × 5 modèles: textes lisibles, aucun débordement', async () => {
    let tab; // a new one for each model: a single tab does not survive 400 pages
    const [{ draft }] = await rows('select draft from micropages where tenant_id=$1', [A]);
    const weak = () => tab.evaluate(() => {
      const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const rgba = (c) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data]; };
      const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const bad = [];
      for (const e of document.querySelectorAll('.mp *')) {
        if (!e.checkVisibility() || e.closest('.mp-sr,.mp-map,dialog') || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        let ground = null, picture = false; for (let p = e; p && !ground; p = p.parentElement) { const s = getComputedStyle(p); const c = rgba(s.backgroundColor); if (c[3] === 255) ground = c.slice(0, 3); else if (s.backgroundImage !== 'none' || p.matches('[data-model=immersion] .mp-area,[data-model=immersion] .mp-id')) { picture = true; break; } }
        if (picture || !ground) continue; const s = getComputedStyle(e), [x, y] = [lum(rgba(s.color).slice(0, 3)), lum(ground)], ratio = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
        if (ratio < (parseFloat(s.fontSize) >= 24 ? 3 : 4.4)) bad.push(`${e.innerText.slice(0, 30)} ${ratio.toFixed(1)}`);
      }
      return [...new Set(bad)];
    });
    const fits = (label) => tab.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, [...document.querySelectorAll('.mp h1,.mp h2,.mp h3,.mp-big,.mp-btn,.mp-bar>*,.mp-price')].filter((e) => e.checkVisibility() && (e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + 1) && !e.closest('.mp-reel')).map((e) => e.innerText)]).then((r) => { if (!r[0] || r[1].length) wrong.push(`${label}: ${r[0] ? '' : 'page trop large '}${r[1].join(' | ')}`); });
    const wrong = [], views = ['', '&view=properties', '&view=detail&id=villa'];
    for (const model of MODELS) {
      tab = await open(agentA.context());
      for (const palette of theming.PALETTES) {
        await rows('update micropages set draft=$2 where tenant_id=$1', [A, { ...draft, theme: { palette: palette.id } }]);
        for (const width of [390, 1440]) for (const view of views) { await tab.setViewportSize({ width, height: 900 }); await tab.goto(`${home}?apercu=micropage&modele=${model}${view}`); wrong.push(...(await weak()).map((x) => `${model} ${palette.name} ${width} ${view}: ${x}`)); if (!view) await tab.screenshot({ path: `${out}/ambiance-${model}-${palette.id}-${width}.png` }); }
      }
      for (const font of theming.FONTS) {
        await rows('update micropages set draft=$2 where tenant_id=$1', [A, { ...draft, theme: { font: font.id } }]);
        for (const width of [360, 820, 1440]) for (const view of views) { await tab.setViewportSize({ width, height: 900 }); await tab.goto(`${home}?apercu=micropage&modele=${model}${view}`); await tab.evaluate(() => document.fonts.ready); await fits(`${model} ${font.name} ${width} ${view}`); if (!view && width === 1440) await tab.screenshot({ path: `${out}/police-${model}-${font.id}.png` }); }
      }
      await tab.close();
    }
    await rows('update micropages set draft=$2 where tenant_id=$1', [A, draft]);
    if (wrong.length) fs.writeFileSync('test-results/palette.txt', wrong.join('\n')); assert.deepEqual(wrong, []);
  });
  // Thumbnails of the model picker: node tests/micropage.mjs thumbs
  if (process.argv[2] === 'thumbs') {
    const wanted = MODELS.filter((model) => !process.argv[3] || process.argv.slice(3).includes(model));
    api.files.clear();
    await rows("update micropages set draft = draft || '{\"name\":\"Votre nom\",\"intro\":\"Votre agent immobilier, à votre écoute.\",\"photo\":\"\"}' where tenant_id=$1", [A]);
    await agentA.setViewportSize({ width: 420, height: 560 });
    for (const model of wanted) { await agentA.goto(`${home}?apercu=micropage&modele=${model}`); await agentA.evaluate(() => document.fonts.ready); await sharp(await agentA.screenshot()).webp({ quality: 82 }).toFile(`public/assets/micropage/${model}.webp`); }
  }
  await step('CRM utilisable sur mobile', async () => { await agentA.setViewportSize({ width: 390, height: 844 }); await agentA.goto(modeles); await agentA.screenshot({ path: `${out}/crm-mobile.png`, fullPage: true }); const size = await agentA.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert.ok(size[0] <= size[1], String(size)); });
  await step('aucune erreur JavaScript dans le navigateur', async () => { assert.deepEqual([...new Set(problems)], []); });
  await step('le faux Supabase a compris toutes les requêtes', async () => { assert.deepEqual([...new Set(api.unsupported)], []); });
} finally {
  await browser?.close(); server.kill(); await api.stop();
}
console.log(`\n${passed} PASS, ${failed} FAIL`);
if (failed) { console.log(log.slice(-2500)); process.exitCode = 1; }
process.exit();
