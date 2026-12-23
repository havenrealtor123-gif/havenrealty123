const { chromium } = require('playwright');
const { createClient } = require('@supabase/supabase-js');
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
const base = 'http://127.0.0.1:39211';
const email = `haven-websync-${Date.now()}@example.com`;
const password = `Audit-${crypto.randomUUID()}!`;
const results = [];
const browserErrors = [];
const check = (res, label) => { if (res.error) throw new Error(`${label}: ${res.error.message}`); return res.data; };
const eventually = async (fn, label) => { for (let i=0;i<35;i++) { if (await fn()) return; await new Promise(r=>setTimeout(r,300)); } throw new Error(`${label} did not persist`); };
let userId, tenantId, browser;
(async () => {
  try {
    userId = check(await db.auth.admin.createUser({ email, password, email_confirm: true }), 'user').user.id;
    tenantId = check(await db.from('tenant_members').select('tenant_id').eq('user_id', userId).single(), 'tenant').tenant_id;
    browser = await chromium.launch({ headless: true, executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' });
    const ctx = await browser.newContext();
    const crm = await ctx.newPage();
    crm.on('pageerror', e => browserErrors.push(e.message));
    await crm.goto(base + '/auth/login');
    await crm.locator('#login-email').fill(email);
    await crm.locator('#login-password').fill(password);
    await crm.locator('button[type=submit]').click();
    await crm.waitForURL('**/account*');
    await crm.goto(base + '/properties/new');
    await crm.locator('[name=address]').fill('8 Rue du Test');
    await crm.locator('[name=city]').fill('Bordeaux');
    await crm.locator('[name=price]').fill('380000');
    await crm.locator('[name=status]').selectOption('Actif');
    await crm.locator('[name=visibility]').selectOption('public');
    await crm.getByRole('button', { name: 'Créer la propriété' }).click();
    await crm.getByText('Propriété ajoutée.').waitFor();
    const property = check(await db.from('properties').select('id').eq('tenant_id', tenantId).single(), 'property');
    results.push('CRM property created');

    await crm.goto(base + '/website');
    await crm.locator('#f-title').fill('Horizon Bordeaux');
    await crm.locator('#f-tagline').fill('Votre maison à Bordeaux');
    await crm.locator('#f-bio').fill('Agence indépendante à Bordeaux.');
    await crm.locator('#f-accent').fill('#137c72');
    await crm.locator('#f-seoTitle').fill('Horizon Bordeaux | Immobilier');
    await crm.locator('#f-seoDescription').fill('Votre agence immobilière à Bordeaux.');
    await crm.locator('#f-publicPhone').fill('05 56 00 00 00');
    await crm.getByRole('button', { name: 'Enregistrer le site' }).click();
    await crm.waitForURL('**/website?ok=identity');
    const pub = await browser.newPage();
    pub.on('pageerror', e => browserErrors.push(e.message));
    const publicUrl = base + '/vitrine/' + tenantId;
    await pub.goto(publicUrl);
    const text = await pub.locator('body').innerText();
    if (!text.includes('Horizon Bordeaux') || !text.includes('Votre maison à Bordeaux') || !text.includes('8 Rue du Test')) throw new Error('Public identity or listing missing');
    if ((await pub.title()) !== 'Horizon Bordeaux | Immobilier') throw new Error('SEO title not applied');
    if ((await pub.locator('meta[name=description]').getAttribute('content')) !== 'Votre agence immobilière à Bordeaux.') throw new Error('SEO description not applied');
    const accent = await pub.locator('#app').evaluate(el => el.style.getPropertyValue('--hw-gold'));
    if (accent !== '#137c72') throw new Error('Accent not applied: ' + accent);
    await pub.goto(publicUrl + '?view=contact');
    const contactText = await pub.locator('body').innerText();
    if (!contactText.includes('Agence indépendante à Bordeaux.') || !contactText.includes('05 56 00 00 00') || !contactText.includes(email)) throw new Error('Public contact details not applied');
    results.push('identity, SEO, accent, contact details, listing');

    await crm.goto(base + '/website?tab=perso');
    await crm.locator('#f-bg').fill('#f0efe2');
    await crm.locator('#f-fg').fill('#232323');
    await crm.locator('#f-font').selectOption('Georgia');
    await crm.getByRole('button', { name: 'Enregistrer le thème' }).click();
    await crm.waitForURL('**/website?tab=perso&ok=theme');
    await pub.goto(publicUrl);
    const theme = await pub.locator('#app').evaluate(el => ({ bg: el.style.getPropertyValue('--haven-background'), fg: el.style.getPropertyValue('--haven-foreground'), font: el.style.getPropertyValue('--haven-font') }));
    if (theme.bg !== '#f0efe2' || theme.fg !== '#232323' || theme.font !== 'Georgia') throw new Error('Theme not applied: ' + JSON.stringify(theme));
    results.push('background, foreground, font');

    await crm.goto(base + '/website?tab=perso');
    const sectionForm = crm.locator('form:has(button:has-text("Enregistrer les sections"))');
    const sectionRows = sectionForm.locator('.list-row');
    for (let i=0;i<await sectionRows.count();i++) {
      const row = sectionRows.nth(i);
      const label = await row.innerText();
      if (!label.includes('Présentation') && !label.includes('Biens en vedette')) await row.locator('input[type=checkbox]').uncheck();
    }
    await sectionForm.getByRole('button', { name: 'Enregistrer les sections' }).click();
    await crm.waitForURL('**/website?tab=perso&ok=sections');
    const savedSections = check(await db.from('tenants').select('website').eq('id', tenantId).single(), 'sections').website.sections;
    if (JSON.stringify(savedSections) !== JSON.stringify(['about','listings'])) throw new Error('Sections not saved: ' + JSON.stringify(savedSections));
    await pub.goto(publicUrl);
    const homeText = await pub.locator('#hw-main').innerText();
    if (!homeText.includes('8 Rue du Test') || !homeText.includes('Agence indépendante à Bordeaux.')) throw new Error('Selected sections missing');
    results.push('sections persisted and rendered');

    await crm.goto(base + '/website?tab=perso');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9YcF61sAAAAASUVORK5CYII=', 'base64');
    for (const kind of ['logo', 'hero-image']) {
      const form = crm.locator(`form:has(input[name=kind][value="${kind}"]):has(input[name=file])`);
      await form.locator('input[name=file]').setInputFiles({ name: `${kind}.png`, mimeType: 'image/png', buffer: png });
      await form.getByRole('button', { name: 'Téléverser' }).click();
      await crm.waitForURL('**/website?tab=perso&ok=media');
      await crm.goto(base + '/website?tab=perso');
    }
    await pub.goto(publicUrl);
    const logo = await pub.locator('.hw-brand img').first().getAttribute('src');
    const hero = await pub.locator('.haven-hero-image').first().getAttribute('src');
    if (!logo?.includes('haven-media') || !hero?.includes('haven-media')) throw new Error('Public uploaded media missing');
    if (!(await pub.request.get(logo)).ok() || !(await pub.request.get(hero)).ok()) throw new Error('Public media URL not accessible');
    results.push('logo and hero image upload/render');

    await pub.goto(publicUrl + '?view=contact&bien=' + property.id);
    await pub.locator('form:has(input[name=tenant]) [name=name]').fill('Nadia Exemple');
    await pub.locator('form:has(input[name=tenant]) [name=email]').fill('nadia@example.com');
    await pub.locator('form:has(input[name=tenant]) [name=phone]').fill('0612345678');
    await pub.locator('form:has(input[name=tenant]) [name=message]').fill('Je souhaite visiter ce bien.');
    await pub.getByRole('button', { name: 'Envoyer ma demande' }).click();
    await pub.waitForURL('**/vitrine/*?sent=1#contact');
    const lead = check(await db.from('leads').select('id,source').eq('tenant_id', tenantId).eq('email', 'nadia@example.com').single(), 'public lead');
    const inquiry = check(await db.from('inquiries').select('id,lead_id,property_id,kind').eq('tenant_id', tenantId).single(), 'public inquiry');
    const task = check(await db.from('tasks').select('id,lead_id').eq('tenant_id', tenantId).single(), 'public task');
    if (lead.source !== 'Vitrine' || inquiry.lead_id !== lead.id || inquiry.property_id !== property.id || inquiry.kind !== 'Visite' || task.lead_id !== lead.id) throw new Error('Public contact CRM sync failed');
    await crm.goto(base + '/website');
    if (!(await crm.locator('body').innerText()).includes('Nadia Exemple')) throw new Error('Contact not shown in CRM website overview');
    results.push('public form -> lead, inquiry, task, CRM overview');

    await crm.locator('input[name=autoTask]').uncheck();
    await crm.locator('input[name=visits]').uncheck();
    await crm.locator('input[name=sellers]').uncheck();
    await crm.getByRole('button', { name: 'Enregistrer le site' }).click();
    await crm.waitForURL('**/website?ok=identity');
    await pub.goto(publicUrl + '?view=contact');
    const options = await pub.locator('select[name=kind] option').allTextContents();
    if (options.length !== 1 || options[0] !== 'Contact') throw new Error('Disabled contact kinds still shown');
    await pub.locator('form:has(input[name=tenant]) [name=name]').fill('Paul Exemple');
    await pub.locator('form:has(input[name=tenant]) [name=email]').fill('paul@example.com');
    await pub.locator('form:has(input[name=tenant]) [name=message]').fill('Bonjour, merci de me rappeler.');
    await pub.getByRole('button', { name: 'Envoyer ma demande' }).click();
    await pub.waitForURL('**/vitrine/*?sent=1#contact');
    if (check(await db.from('tasks').select('id').eq('tenant_id', tenantId), 'tasks').length !== 1) throw new Error('Auto task disabled but task created');
    results.push('form options and autoTask off');

    await crm.goto(base + '/website');
    await crm.locator('input[name=contact]').uncheck();
    await crm.getByRole('button', { name: 'Enregistrer le site' }).click();
    await crm.waitForURL('**/website?ok=identity');
    await pub.goto(publicUrl + '?view=contact');
    if (await pub.locator('form:has(input[name=tenant])').count()) throw new Error('Disabled contact form visible');
    results.push('contact form disabled');

    await crm.goto(base + '/website');
    await crm.getByRole('button', { name: 'Désactiver le site' }).click();
    await eventually(async () => check(await db.from('tenants').select('website').eq('id', tenantId).single(), 'site status').website.enabled === false, 'site disable');
    await pub.goto(publicUrl);
    if (!(await pub.locator('body').innerText()).includes('désactivé')) throw new Error('Disabled site still public');
    results.push('site activation applied publicly');
    if (browserErrors.length) throw new Error('Browser errors: ' + browserErrors.join(' | '));
    console.log(JSON.stringify({ results, browserErrors }, null, 2));
  } finally {
    if (browser) await browser.close();
    if (tenantId) {
      const files = await db.storage.from('haven-media').list(`${tenantId}/site`);
      if (files.data?.length) await db.storage.from('haven-media').remove(files.data.map(f => `${tenantId}/site/${f.name}`));
      await db.from('tenants').delete().eq('id', tenantId);
    }
    if (userId) await db.auth.admin.deleteUser(userId);
  }
})().catch(e => { console.error(e.message, JSON.stringify(results)); process.exit(1); });
