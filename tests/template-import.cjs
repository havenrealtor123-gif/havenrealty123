// node tests/template-import.cjs [path-to-a-HAVEN.zip]
// Exercises the real import/export handlers with isolated database and storage doubles.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const JSZip = require('jszip');

require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, filename);

let db;
let allowed = true;
class AdminError extends Error { constructor(status, message) { super(message); this.status = status; } }
const originalLoad = Module._load;
Module._load = function (request, parent, ...args) {
  if (request.endsWith('/supabase/admin')) return { createAdminClient: () => db };
  if (request.endsWith('/admin/authz')) return {
    AdminError, requireAdmin: async () => ({ role: allowed ? 'superadmin' : 'support', userId: 'test-admin' }),
    isSuper: role => role === 'superadmin', assertRole: ok => { if (!ok) throw new AdminError(403, 'Forbidden'); },
    errorResponse: error => Response.json({ error: error.message }, { status: error.status || 500 }),
  };
  return originalLoad.call(this, request, parent, ...args);
};
const { POST, GET } = require('../src/app/api/admin/templates/package/route.ts');
const { defaultDesign } = require('../src/lib/templates/package.ts');
const { suggestedTemplateName, templateSlug, importCandidate } = require('../src/lib/templates/import-identity.ts');

function database() {
  const rows = {
    templates: [{ id: 'prestige', name: 'Prestige', description: 'Crème et or' }],
    template_versions: [{ template_id: 'prestige', version: 1, renderer: 'prestige', minimum_plan: 'Standard', section_order: [], design: defaultDesign('prestige'), status: 'published' }],
    audit_events: [],
  };
  const files = new Map();
  return {
    rows, files, failUpload: false, failVersion: false,
    from(table) {
      let action = 'select', values, descending = false;
      const filters = [];
      const query = {
        select() { return this; },
        insert(value) { action = 'insert'; values = value; return this; },
        update(value) { action = 'update'; values = value; return this; },
        delete() { action = 'delete'; return this; },
        eq(key, value) { filters.push(row => row[key] === value); return this; },
        order() { descending = true; return this; }, limit() { return this; },
        maybeSingle() { return this; }, single() { return this; },
        then(resolve, reject) {
          return Promise.resolve().then(() => {
            const matches = rows[table].filter(row => filters.every(filter => filter(row)));
            if (action === 'insert') {
              if (table === 'templates' && rows.templates.some(row => row.id === values.id)) return { error: { code: '23505', message: 'Duplicate identity' } };
              if (table === 'template_versions' && db.failVersion) return { error: { message: 'Version failed' } };
              rows[table].push(structuredClone(values));
            }
            if (action === 'update') matches.forEach(row => Object.assign(row, values));
            if (action === 'delete') rows[table] = rows[table].filter(row => !matches.includes(row));
            if (descending) matches.sort((a, b) => b.version - a.version);
            return { data: matches[0] || null, error: null };
          }).then(resolve, reject);
        },
      };
      return query;
    },
    storage: { from(bucket) { return {
      async upload(key, data) {
        if (db.failUpload) return { error: new Error('Storage failed') };
        files.set(`${bucket}/${key}`, Buffer.from(data)); return { error: null };
      },
      async download(key) { const data = files.get(`${bucket}/${key}`); return data ? { data: new Blob([data]) } : { error: new Error('Missing archive') }; },
      async remove(keys) { keys.forEach(key => files.delete(`${bucket}/${key}`)); return { error: null }; },
      getPublicUrl(key) { return { data: { publicUrl: `https://example.test/${bucket}/${key}` } }; },
    }; } },
  };
}

async function fixture() {
  const zip = new JSZip();
  zip.file('haven-template.json', JSON.stringify({ format: 'haven-template-v1', id: 'prestige', name: 'Prestige', description: 'Crème et or', renderer: 'prestige', minimumPlan: 'Standard', sectionOrder: ['services'], design: defaultDesign('prestige') }));
  zip.file('index.html', '<html></html>'); zip.file('public-preview.html', '<html></html>');
  zip.file('assets/website/site.js', '// shared script');
  zip.file('assets/website/site.css', 'body { color: #123456 }');
  zip.file('assets/website/custom.css', '.hero { background: url(architecture.svg) }');
  zip.file('assets/website/architecture.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
  zip.file('pages.json', JSON.stringify({ home: { title: 'Alpha personnalisé', intro: 'Bienvenue' } }));
  return zip.generateAsync({ type: 'nodebuffer' });
}

async function upload(bytes, fields = {}, filename = 'haven-modele-Alpha.zip') {
  const form = new FormData();
  form.set('file', new File([bytes], filename)); form.set('mode', 'new');
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const response = await POST(new Request('http://localhost/api/admin/templates/package', { method: 'POST', body: form }));
  return { status: response.status, body: await response.json() };
}

(async () => {
  assert.equal(suggestedTemplateName('haven-modele-Alpha.zip'), 'Alpha');
  assert.equal(suggestedTemplateName('haven-modèle-Élite-v12.zip'), 'Élite');
  assert.equal(templateSlug('Élite & Chic'), 'elite-chic');
  assert.equal(importCandidate('x'.repeat(60), 100).length, 60);
  const bytes = await fixture();
  db = database();
  const original = structuredClone(db.rows.templates[0]);
  let result = await upload(bytes, { name: 'Alpha' });
  assert.equal(result.status, 200); assert.equal(result.body.id, 'alpha'); assert.equal(result.body.version, 1);
  assert.deepEqual(db.rows.templates[0], original);
  const version = db.rows.template_versions.find(row => row.template_id === 'alpha');
  assert.equal(version.status, 'draft');
  assert.equal(version.design.pages.home.title, 'Alpha personnalisé');
  assert.match(version.design.customCss, /https:\/\/example.test\/haven-template-assets\/alpha\/v1\/architecture.svg/);
  const downloaded = await GET(new Request('http://localhost/api/admin/templates/package?id=alpha&version=1'));
  assert.equal(downloaded.status, 200);
  const zip = await JSZip.loadAsync(await downloaded.arrayBuffer());
  const manifest = JSON.parse(await zip.file('haven-template.json').async('string'));
  assert.equal(manifest.id, 'alpha'); assert.equal(manifest.name, 'Alpha');
  assert.equal(JSON.parse(await zip.file('pages.json').async('string')).home.title, 'Alpha personnalisé');
  result = await upload(bytes, { name: 'Alpha' });
  assert.equal(result.body.id, 'alpha-2');
  result = await upload(bytes);
  assert.equal(result.body.id, 'prestige-2');
  result = await upload(bytes, { mode: 'version', target: 'alpha' });
  assert.equal(result.status, 200); assert.equal(result.body.id, 'alpha'); assert.equal(result.body.version, 2);
  const updatedZip = await JSZip.loadAsync(db.files.get('haven-template-packages/alpha/v2/source.zip'));
  assert.equal(JSON.parse(await updatedZip.file('haven-template.json').async('string')).name, 'Alpha');
  assert.equal(db.rows.template_versions.find(row => row.template_id === 'prestige').status, 'published');
  console.log('PASS: new model, duplicate identifiers, preserved content, download and new version.');

  db = database();
  assert.equal((await upload(bytes, { name: '!!!' })).status, 400);
  assert.equal((await upload(bytes, { mode: 'version', target: 'missing' })).status, 404);
  assert.equal((await upload(Buffer.from('not a zip'))).status, 400);
  allowed = false;
  assert.equal((await upload(bytes)).status, 403);
  allowed = true;
  assert.equal(db.rows.templates.length, 1);
  for (const failure of ['failUpload', 'failVersion']) {
    db = database(); db[failure] = true;
    assert.equal((await upload(bytes, { name: 'Alpha' })).status, 400);
    assert.equal(db.rows.templates.length, 1); assert.equal(db.rows.template_versions.length, 1); assert.equal(db.files.size, 0);
  }
  console.log('PASS: invalid imports, access control and rollback after storage/version failure.');

  if (process.argv[2]) {
    db = database();
    const filename = path.basename(process.argv[2]);
    const result = await upload(fs.readFileSync(process.argv[2]), { name: suggestedTemplateName(filename) }, filename);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body.id, 'alpha');
    console.log('PASS: supplied Alpha ZIP imported using isolated storage/database.');
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
