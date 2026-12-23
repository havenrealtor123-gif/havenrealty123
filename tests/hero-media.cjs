// node tests/hero-media.cjs — isolated browser checks; no production writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { chromium, expect } = require('@playwright/test');
const compile = filename => ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
require.extensions['.ts'] = (module, filename) => module._compile(compile(filename), filename);
const { resolveHeroMedia } = require('../src/core/hero-media.ts');
const { createDraft } = require('../src/core/demo.ts');
const { defaults } = require('../src/core/catalog.ts');

const photo = 'https://media.test/personal-photo.png';
const video = 'https://media.test/personal-video.mp4';
const design = { heroPosterUrl: 'https://media.test/template-poster.png', heroVideoUrl: 'https://media.test/template-video.mp4' };
assert.deepEqual(resolveHeroMedia({ heroImage: photo }, design), { image: photo, video: '' });
assert.deepEqual(resolveHeroMedia({ heroImage: photo, heroVideo: video }, design), { image: photo, video });
assert.deepEqual(resolveHeroMedia({ heroVideo: video }, design), { image: design.heroPosterUrl, video });
assert.deepEqual(resolveHeroMedia({}, design), { image: design.heroPosterUrl, video: design.heroVideoUrl });
assert.deepEqual(resolveHeroMedia({ heroImage: photo }), { image: photo, video: '' });
assert.deepEqual(resolveHeroMedia({}), { image: '', video: '' });
console.log('PASS: shared server/preview media priority (personal photo, personal video, model defaults).');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    await page.route('https://media.test/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0LsAAAAASUVORK5CYII=', 'base64') }));
    await page.setContent('<html><body class="hw-site"><div id="app"><main id="hw-main"></main></div></body></html>');
    for (const filename of ['public/assets/website/site.css', 'public/assets/website/templates.css']) await page.addStyleTag({ content: fs.readFileSync(filename, 'utf8') });
    const sources = Object.fromEntries(['public-site', 'demo', 'catalog', 'palette', 'hero-media'].map(name => ['./' + name, compile(`src/core/${name}.ts`)]));
    await page.evaluate(sources => {
      const cache = {};
      function require(name) {
        if (cache[name]) return cache[name].exports;
        const module = cache[name] = { exports: {} };
        new Function('module', 'exports', 'require', sources[name])(module, module.exports, require);
        return module.exports;
      }
      window.applyHeroTest = require('./public-site').applyPresentation;
    }, sources);
    const site = createDraft({ tenant: 'agent', plan: 'Team', profile: {}, website: {
      title: 'Identité conservée', tagline: 'Titre personnalisé', heroImage: photo,
      logo: 'https://media.test/logo.png', agentPhoto: 'https://media.test/portrait.png', primary: '#123456', secondary: '#654321', accent: '#aabbcc',
    } });
    site.content = { 'home:hero:subtitle': 'Sous-titre conservé' };
    site.navigation = [{ view: 'contact', label: 'Mon contact' }];
    site.settings = { contact: true, visits: false };
    const apply = async (config, initialMedia) => page.evaluate(({ config, initialMedia }) => {
      if (initialMedia !== undefined) document.getElementById('hw-main').innerHTML = `<section class="hw-hero">${initialMedia}<div class="hw-hero-shade"></div><div class="hw-hero-content"><h1>Titre</h1><p>Sous-titre</p></div></section>`;
      const before = JSON.stringify(config);
      window.applyHeroTest(config, { tenant: 'agent', route: 'home', preview: false, live: true, link: view => 'https://haven.test/?view=' + view });
      return JSON.stringify(config) === before;
    }, { config, initialMedia });

    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const model of defaults) {
        const chosen = { ...site, model: model.id, version: { ...model.versions[0], design } };
        assert.equal(await apply(chosen, '<video src="https://media.test/template-video.mp4"></video>'), true);
        await expect(page.locator('.hw-hero video')).toHaveCount(0);
        await expect(page.locator('.haven-hero-image')).toHaveAttribute('src', photo);
        await expect(page.locator('.haven-hero-image')).toBeVisible();
        await expect(page.locator('.hw-hero h1')).toHaveText(site.tagline);
        await expect(page.locator('.hw-hero-content p')).toHaveText(site.content['home:hero:subtitle']);
        expect(await page.locator('.haven-hero-image').evaluate(img => getComputedStyle(img).objectFit)).toBe('cover');
        // A server-rendered photo must also update to the user's chosen video in Studio.
        assert.equal(await apply({ ...chosen, heroVideo: video }), true);
        await expect(page.locator('.haven-hero-image')).toHaveCount(0);
        await expect(page.locator('.hw-hero video')).toHaveAttribute('src', video);
        await expect(page.locator('.hw-hero video')).toHaveAttribute('poster', photo);
        // Switching back to a photo must remove the video, including an imported model's video.
        await apply(chosen);
        await expect(page.locator('.hw-hero video')).toHaveCount(0);
        await expect(page.locator('.haven-hero-image')).toHaveAttribute('src', photo);
        await apply({ ...chosen, heroImage: '', heroVideo: '' });
        await expect(page.locator('.hw-hero video')).toHaveAttribute('src', design.heroVideoUrl);
      }
    }
    console.log('PASS: all five layouts at desktop/mobile sizes, imported model video, image/video transitions and unchanged personal settings.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
