import { expect, test, type Page } from '@playwright/test';

const reference = 'http://127.0.0.1:39173';

test.beforeEach(async ({ context }) => {
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
});

async function agent(page: Page, base = '') {
  await page.goto(base + '/login.html?tenant=morgan');
  await page.locator('#login-form input[name=email]').fill('alex.morgan@example.com');
  await page.locator('#login-form input[name=password]').fill('Haven2026!');
  await page.locator('#login-form [type=submit]').click();
  await expect(page.locator('#content')).toBeVisible();
}

async function admin(page: Page, base = '') {
  await page.goto(base + '/admin/index.html');
  await page.locator('input[name=email]').fill('admin@haven.example');
  await page.locator('input[name=password]').fill('AdminHaven2026!');
  await page.locator('button[type=submit]').click();
  await expect(page.locator('#content')).toBeVisible();
}

test('Comparaison des écrans CRM issus de l’archive', async ({ context }) => {
  const before = await context.newPage();
  const after = await context.newPage();
  await agent(before, reference);
  await agent(after);
  for (const screen of ['index', 'properties', 'property-detail?id=p1', 'add-property', 'leads', 'lead-detail?id=l1', 'pipeline', 'calendar', 'tasks', 'analytics', 'ai-assistant', 'settings', 'website', 'website?tab=domains']) {
    const url = '/' + screen.replace(/\?|$/, match => '.html' + match);
    const select = '#content';
    await Promise.all([before.goto(reference + url), after.goto(url)]);
    await Promise.all([expect(before.locator(select)).toBeVisible(), expect(after.locator(select)).toBeVisible()]);
    const scrub = (source: string) => source.replace(/\s*Studio\s*/, ' ').replace(/127\.0\.0\.1:3917[23]/g,'localhost').replace(/\s+/g,' ').trim();
    expect(scrub(await after.locator(select).innerText()), screen).toEqual(scrub(await before.locator(select).innerText()));
  }
  await Promise.all([before.goto(reference + '/index.html'), after.goto('/index.html')]);
  await expect(after.locator('.sidebar')).toBeVisible();
  expect(await after.locator('.sidebar').boundingBox()).toEqual(await before.locator('.sidebar').boundingBox());
});

test('Comparaison Prestige et Admin avant modifications', async ({ context }) => {
  const before = await context.newPage();
  const after = await context.newPage();
  await Promise.all([admin(before, reference), admin(after)]);
  for (const view of ['dashboard','agents','accounts','subscriptions','plans','billing','sites','integrations','support','analytics','health','settings']) {
    await Promise.all([before.goto(reference + '/admin/index.html#' + view),after.goto('/admin/index.html#' + view)]);
    await expect(after.locator('#content h1')).toHaveText(await before.locator('#content h1').innerText());
    expect(await after.locator('#content').innerText(), view).toEqual(await before.locator('#content').innerText());
  }
  for (const width of [1440,390]) {
    for (const page of [before,after]) await page.setViewportSize({ width, height:900 });
    for (const view of ['home','properties','detail&id=p1','contact','about','services','blog','faq','favorites']) {
      const url = '/public-preview.html?tenant=morgan&demo=1&view=' + view;
      await Promise.all([before.goto(reference + url), after.goto(url)]);
      await Promise.all([expect(before.locator('#hw-main')).toBeVisible(),expect(after.locator('#hw-main')).toBeVisible()]);
      expect(await after.locator('#hw-main').innerText(), view).toEqual(await before.locator('#hw-main').innerText());
      expect(await after.locator('#hw-main').boundingBox(), view).toEqual(await before.locator('#hw-main').boundingBox());
    }
  }
});

test('Annonce visible, demande dédupliquée et retrait dans les deux versions', async ({ context }) => {
  for (const base of [reference, '']) {
    const page = await context.newPage();
    await agent(page, base);
    await page.goto(base + '/property-detail.html?id=p1');
    await page.locator('[data-action="publish-property:p1"]').click();
    await page.goto(base + '/public-preview.html?tenant=morgan&view=detail&id=p1');
    await expect(page.locator('#hw-main')).toContainText('1248 Oakwood Drive');
    for (let index = 0; index < 2; index++) {
      await page.getByRole('button',{name:'Demander une visite'}).first().click();
      const form = page.locator('#public-contact-form');
      await form.locator('[name=name]').fill('Camille Démo');
      await form.locator('[name=email]').fill(index ? 'CAM_TEST@example.com' : 'cam_test@example.com');
      await form.locator('[name=message]').fill('Je souhaite visiter ce bien.');
      await form.locator('[name=consent]').check();
      await form.locator('button[type=submit]').click();
      await expect(page.locator('.modal')).toContainText('Demande enregistrée');
      await page.keyboard.press('Escape');
    }
    const result = await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem('haven-crm-v1')!);
      return {
        leads: state.leads.filter((lead: {email: string}) => lead.email === 'cam_test@example.com').length,
        requests: state.inquiries.filter((entry: {email: string; propertyId: string}) => entry.email === 'cam_test@example.com' && entry.propertyId === 'p1').length,
        tasks: state.tasks.filter((entry: {title: string}) => entry.title.includes('Camille Démo')).length,
      };
    });
    expect(result).toEqual({ leads:1,requests:2,tasks:2 });
    await page.goto(base + '/property-detail.html?id=p1');
    await page.locator('[data-action="unpublish-property:p1"]').click();
    await page.goto(base + '/public-preview.html?tenant=morgan&view=detail&id=p1');
    await expect(page.locator('#hw-main')).not.toContainText('1248 Oakwood Drive');
  }
});

test('Studio, dimensions, offres, publication et restauration', async ({ page }) => {
  await agent(page);
  await page.goto('/website.html?tab=domains');
  await page.locator('#v3-slug').fill('agence-morgan-demo');
  await page.locator('#domain-slug-form button[type=submit]').click();
  await expect(page.locator('.v3-domain-current').first()).toContainText('agence-morgan-demo.haven.example');
  await page.getByRole('button',{name:'Ajouter un domaine',exact:true}).click();
  await page.locator('#domain-add-form [name=domain]').fill('morgan-haven-demo.com');
  await page.locator('#domain-add-form button[type=submit]').click();
  await page.locator('#domain-dns-form [name=ownership]').check();
  await page.locator('#domain-dns-form [name=configured]').check();
  await page.locator('#domain-dns-form button[type=submit]').click();
  await expect(page.locator('.v3-domain-row')).toContainText('Connecté (simulation)');
  await page.locator('.v3-domain-row').getByRole('button',{name:'Définir principal'}).click();
  await expect(page.locator('.v3-domain-value').first()).toContainText('morgan-haven-demo.com');
  await page.goto('/website.html?tab=studio');
  const studio = page.locator('.haven-studio');
  const preview = page.frameLocator('iframe[title="Aperçu du site"]');
  for (const model of ['Prestige','Luxury','Modern','Minimal','Corporate']) {
    await studio.getByRole('button',{name:'Prévisualiser ' + model, exact:true}).click();
    await expect(preview.locator('#app')).toHaveAttribute('data-haven-layout', model.toLowerCase());
  }
  for (const [label, width] of [['Tablette',768],['Mobile',390],['Bureau',1280]] as const) {
    await studio.getByRole('button',{name:label,exact:true}).click();
    await expect(page.locator('iframe')).toHaveCSS('width', width + 'px');
  }
  await expect(studio.getByRole('button',{name:'Choisir Corporate'})).toBeEnabled();
  const storageBefore = await page.evaluate(() => localStorage.getItem('haven-crm-v1'));
  const published = await page.context().newPage();
  const stable = '/public-preview.html?tenant=morgan';
  await studio.getByRole('button',{name:'Choisir Modern'}).click();
  await studio.getByRole('button',{name:'Identité et SEO'}).click();
  await studio.getByLabel('Titre du hero').fill('Votre agence dans le quartier');
  await studio.getByLabel('Image du hero').fill('/assets/website/hero-poster.png');
  await studio.getByRole('button',{name:'Pages et médias'}).click();
  await studio.getByLabel('Sous-titre du hero').fill('Votre projet commence ici.');
  await studio.getByRole('button',{name:'Enregistrer le brouillon'}).click();
  await published.goto(stable);
  await expect(published.locator('.hw-hero h1')).not.toHaveText('Votre agence dans le quartier');
  await expect(preview.locator('.hw-hero h1')).toHaveText('Votre agence dans le quartier');
  await studio.getByRole('button',{name:'Publier',exact:true}).click();
  await published.reload();
  await expect(published.locator('.hw-hero h1')).toHaveText('Votre agence dans le quartier');
  await expect(published.locator('.hw-hero-content p')).toHaveText('Votre projet commence ici.');
  await expect(published.locator('.haven-hero-image')).toHaveAttribute('src','/assets/website/hero-poster.png');
  await expect(published.locator('.haven-hero-search')).toBeVisible();
  await studio.getByRole('button',{name:'Modèles',exact:true}).click();
  await studio.getByRole('button',{name:'Choisir Minimal'}).click();
  await studio.getByRole('button',{name:'Publier',exact:true}).click();
  await published.reload();
  await expect(published.locator('#app')).toHaveAttribute('data-haven-layout','minimal');
  await expect(published.locator('.hw-hero-content p')).toHaveText('Votre projet commence ici.');
  await studio.getByRole('button',{name:'Historique',exact:true}).click();
  await studio.getByRole('button',{name:'Restaurer dans le brouillon'}).last().click();
  await studio.getByRole('button',{name:'Publier',exact:true}).click();
  await published.reload();
  await expect(published.locator('#app')).toHaveAttribute('data-haven-layout','modern');
  expect(new URL(published.url()).pathname + new URL(published.url()).search).toEqual(stable);
  expect(await page.evaluate(() => localStorage.getItem('haven-crm-v1'))).toEqual(storageBefore);
  await page.goto('/website.html?tab=domains');
  await expect(page.locator('.v3-domain-value').first()).toContainText('morgan-haven-demo.com');
  await admin(await page.context().newPage());
  await page.goto('/login.html?tenant=sarah');
  await page.locator('#login-form input[name=email]').fill('sarah.wilson@example.com');
  await page.locator('#login-form input[name=password]').fill('Haven2026!');
  await page.locator('#login-form [type=submit]').click();
  await expect(page.locator('#content')).toBeVisible();
  await page.goto('/website.html?tenant=sarah&tab=studio');
  await expect(studio.getByRole('button',{name:'Choisir Luxury'})).toBeDisabled();
  await expect(studio.getByRole('button',{name:'Choisir Corporate'})).toBeDisabled();
  await expect(studio.getByRole('button',{name:'Choisir Modern'})).toBeEnabled();
});

test('Admin crée, publie, archive une composition et journalise', async ({ page }) => {
  await admin(page);
  await page.getByRole('link',{name:'Modèles de sites web'}).click();
  const panel = page.locator('.haven-studio');
  await panel.getByLabel('Nom',{exact:true}).fill('Terrasses');
  await panel.getByLabel('Description').fill('Catalogue en ouverture');
  await panel.getByLabel('Rendu installé').selectOption('minimal');
  await panel.getByLabel('Sections prioritaires, dans l’ordre choisi').selectOption('listings');
  await panel.getByRole('button',{name:'Créer le brouillon'}).click();
  const card = panel.locator('article').filter({ hasText:'Terrasses' });
  await card.getByRole('button',{name:'Publier v1'}).click();
  await expect(card).toContainText('Publié');
  await card.getByRole('button',{name:'Archiver v1'}).click();
  await expect(card).toContainText('Archivé');
  await page.getByRole('link',{name:'Journal d’audit'}).click();
  await expect(page.locator('#content')).toContainText('Modèle · Archivé');
});

test('Un espace CRM issu de l’archive s’ouvre avec les mêmes données et identifiants', async ({ context }) => {
  const before = await context.newPage();
  await agent(before, reference);
  await before.goto(reference + '/property-detail.html?id=p1');
  await before.locator('[data-action="publish-property:p1"]').click();
  const original = await before.evaluate(() => Object.entries(localStorage));
  const after = await context.newPage();
  // The two test servers have different origins. Seed the target with the original storage entries.
  await after.goto('/login.html');
  await after.evaluate(entries => entries.forEach(([key, value]) => localStorage.setItem(key, value)), original);
  await agent(after);
  await after.goto('/public-preview.html?tenant=morgan&view=properties');
  await expect(after.locator('#hw-results')).toContainText('1248 Oakwood Drive');
  await after.locator('[data-hw=favorite][data-id=p1]').click();
  await after.goto('/public-preview.html?tenant=morgan&view=favorites');
  await expect(after.locator('#hw-results')).toContainText('1248 Oakwood Drive');
  await after.locator('#hw-filter input[name=q]').fill('adresse inexistante');
  await after.locator('#hw-filter button[type=submit]').click();
  await expect(after.locator('#hw-result-count')).toContainText('0 bien(s)');
});
