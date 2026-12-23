// Run against a local server: node tests/storefront-navigation.cjs
const { chromium, expect } = require('@playwright/test');
const fs = require('node:fs');
const ts = require('typescript');

const base = process.env.HAVEN_TEST_BASE_URL || 'http://127.0.0.1:39872';
const tenant = process.env.HAVEN_TEST_TENANT || '87ff4f88-91bb-4031-b263-0b66832edda0';
const home = `${base}/vitrine/${tenant}`;

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ locale: 'fr-FR' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    async function open(view = '') {
      await page.goto(home + (view ? `?view=${view}` : ''), { waitUntil: 'networkidle' });
      // Only set on a tenant with Studio texts; a public page must never have it on.
      await expect(page.locator('#app')).not.toHaveAttribute('data-haven-selection-enabled', 'true');
    }
    await open();
    const editorialModule = ts.transpileModule(fs.readFileSync('src/core/public-site.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const interception = await page.evaluate(source => {
      const exports = {};
      new Function('exports', 'require', source)(exports, () => ({}));
      const root = document.createElement('div');
      root.innerHTML = '<button type="button">Tester</button>';
      const click = () => !root.querySelector('button').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      exports.applyEditorialContent(root, {}, 'home');
      const published = click();
      exports.applyEditorialContent(root, {}, 'home', false, true);
      const studio = click();
      exports.applyEditorialContent(root, {}, 'home');
      return { published, studio, afterPreview: click() };
    }, editorialModule);
    expect(interception).toEqual({ published: false, studio: true, afterPreview: false });
    console.log('Regression: public clicks allowed; Studio selection preserved.');
    if (process.argv.includes('--regression-only')) return;
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ['prestige', 'luxury', 'modern', 'minimal', 'corporate']) {
        await open();
        // All themes share the React tree; switch its CSS selector without writing to the tenant.
        await page.locator('#app').evaluate((root, name) => { root.dataset.havenLayout = name; }, theme);
        await page.locator('.hw-hero-actions a').first().click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await expect(page.getByRole('dialog').locator('form')).toBeVisible();
        await expect(page.getByRole('dialog').locator('p')).toHaveCount(0);
        await page.getByRole('button', { name: 'Fermer', exact: true }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await page.locator('.hw-blog-grid .hw-text-link').first().click();
        await expect(page.getByRole('dialog').locator('p')).toHaveCount(3);
        await page.getByRole('button', { name: 'Parler à un agent' }).click();
        await expect(page.getByRole('dialog').locator('form')).toBeVisible();
        // Empty submit must remain in the dialog and fail browser validation.
        await page.getByRole('dialog').getByRole('button', { name: 'Envoyer ma demande' }).click();
        expect(await page.getByRole('dialog').locator('form').evaluate(form => form.checkValidity())).toBe(false);
        await page.keyboard.press('Escape');
        const footerLinks = page.locator('.hw-footer a');
        const links = await footerLinks.evaluateAll(nodes => nodes.map(a => ({ href: a.href, text: a.textContent.trim() })));
        expect(links.some(link => link.text === 'Le journal')).toBe(false);
        for (const { href } of links) {
          if (!href.startsWith(home)) continue;
          if (theme !== 'prestige' && new URL(href).searchParams.get('view') !== 'services') continue;
          await open();
          await page.locator('#app').evaluate((root, name) => { root.dataset.havenLayout = name; }, theme);
          const link = page.locator('.hw-footer a:visible');
          const index = await link.evaluateAll((nodes, value) => nodes.findIndex(a => a.href === value), href);
          await link.nth(index).click();
          if (new URL(href).searchParams.get('view') === 'contact') {
            await expect(page.getByRole('dialog').locator('form')).toBeVisible();
            await page.keyboard.press('Escape');
          } else await expect(page).toHaveURL(href);
        }
        console.log(`${theme} / ${width}px: contact, article, footer navigation OK`);
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await open();
    await page.locator('.hw-nav a[href$="view=contact"]').click();
    await expect(page.getByRole('dialog').locator('form')).toBeVisible();
    await page.keyboard.press('Escape');
    await open('services');
    await page.locator('.hw-service-detail-link').first().click();
    await expect(page.getByRole('dialog').locator('form')).toBeVisible();
    await page.keyboard.press('Escape');
    await open('properties');
    await page.locator('.hw-filter input[name=q]').fill('navigation-no-results');
    await page.locator('.hw-filter button').click();
    await expect(page).toHaveURL(/q=navigation-no-results/);
    expect(errors).toEqual([]);
    console.log('Custom menu, services, search and browser errors OK. No lead submitted.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
