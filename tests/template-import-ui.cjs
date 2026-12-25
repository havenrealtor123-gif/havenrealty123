// node tests/template-import-ui.cjs
// Mount the actual catalog component with React in a browser. All APIs are isolated.
const { chromium, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const base = 'https://haven.test';

function componentBundle() {
  const modules = {};
  for (const [id, file] of Object.entries({
    react: 'react/cjs/react.production.js',
    'react/jsx-runtime': 'react/cjs/react-jsx-runtime.production.js',
    'react-dom': 'react-dom/cjs/react-dom.production.js',
    'react-dom/client': 'react-dom/cjs/react-dom-client.production.js',
    scheduler: 'scheduler/cjs/scheduler.production.js',
  })) modules[id] = fs.readFileSync(path.join('node_modules', file), 'utf8');
  for (const [id, file] of Object.entries({
    catalog: 'src/components/catalog-panel.tsx',
    './admin-confirm': 'src/components/admin-confirm.tsx',
    '../core/catalog': 'src/core/catalog.ts',
    '../lib/templates/import-identity': 'src/lib/templates/import-identity.ts',
  })) modules[id] = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  return `(() => {
    const sources = ${JSON.stringify(modules)}, cache = {};
    function require(id) {
      if (cache[id]) return cache[id].exports;
      if (!sources[id]) throw new Error('Unknown test module: ' + id);
      const module = cache[id] = { exports: {} };
      new Function('module', 'exports', 'require', sources[id])(module, module.exports, require);
      return module.exports;
    }
    require('react-dom/client').createRoot(document.getElementById('admin')).render(require('react').createElement(require('catalog').CatalogPanel, { context: {} }));
  })();`;
}

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(`${base}/admin`, route => route.fulfill({ contentType: 'text/html', body: '<html lang="fr"><body><div id="admin"></div></body></html>' }));
    await page.route('**/api/admin/**', route => route.fulfill({ status: 500, json: { error: 'Unexpected test request' } }));
    await page.route('**/api/admin/templates', route => route.fulfill({ json: { templates: [{ id: 'prestige', name: 'Prestige', description: 'Original', versions: [], usedBy: [] }] } }));
    let rejectImport = true;
    const submissions = [];
    await page.route('**/api/admin/templates/package', async route => {
      const request = route.request();
      const form = await new Request(request.url(), { method: 'POST', headers: request.headers(), body: request.postDataBuffer() }).formData();
      submissions.push({ name: form.get('name'), mode: form.get('mode'), target: form.get('target') });
      await route.fulfill({ status: rejectImport ? 400 : 200, json: rejectImport ? { error: 'Échec simulé de stockage' } : { message: 'Modèle importé comme brouillon v1.' } });
    });
    await page.route('**/api/admin/mutate', route => route.fulfill({ status: 400, json: { error: 'Création refusée pour le test' } }));
    await page.goto(`${base}/admin`);
    await page.addScriptTag({ content: componentBundle() });
    await expect(page.getByRole('heading', { name: 'Modèles de sites web', exact: true })).toBeVisible();
    const file = page.getByLabel('Archive ZIP HAVEN');
    const name = page.getByLabel('Nom du nouveau modèle');
    const button = page.getByRole('button', { name: 'Importer le modèle', exact: true });
    await file.setInputFiles({ name: 'haven-modele-Alpha.zip', mimeType: 'application/zip', buffer: Buffer.from('mock upload') });
    await expect(name).toHaveValue('Alpha');
    await name.fill('Alpha personnalisé');
    await button.click();
    await expect(page.getByRole('status')).toHaveText('Échec simulé de stockage');
    await expect(name).toHaveValue('Alpha personnalisé');
    await expect(button).toBeEnabled();
    expect(await file.evaluate(element => element.files.length)).toBe(1);
    rejectImport = false;
    await button.click();
    await expect(page.getByRole('status')).toHaveText('Modèle importé comme brouillon v1.');
    await expect(name).toHaveValue('');
    await expect(button).toBeDisabled();
    expect(submissions[1]).toEqual({ name: 'Alpha personnalisé', mode: 'new', target: '' });

    await file.setInputFiles({ name: 'haven-modele-Alpha.zip', mimeType: 'application/zip', buffer: Buffer.from('mock upload') });
    await page.getByLabel('Action', { exact: false }).selectOption('version');
    await expect(name).toHaveCount(0);
    await page.getByLabel('Modèle à faire évoluer').selectOption('prestige');
    await button.click();
    await expect(button).toBeDisabled();
    expect(submissions[2]).toEqual({ name: null, mode: 'version', target: 'prestige' });
    await page.getByLabel('Nom', { exact: true }).fill('Manuel');
    await page.getByLabel('Description', { exact: true }).fill('Description conservée');
    await page.getByRole('button', { name: 'Créer le brouillon' }).click();
    await expect(page.getByRole('status')).toHaveText('Création refusée pour le test');
    await expect(page.getByLabel('Nom', { exact: true })).toHaveValue('Manuel');
    await expect(page.getByLabel('Description', { exact: true })).toHaveValue('Description conservée');
    expect(errors).toEqual([]);
    console.log('PASS: suggested/editable name, failure preserves form, success clears upload, version target and manual failure recovery.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
