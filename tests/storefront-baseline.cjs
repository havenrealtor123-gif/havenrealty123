// Visual + markup baseline of the five website models. Read-only: GET requests only.
//   node tests/storefront-baseline.cjs capture   (before a change)
//   node tests/storefront-baseline.cjs compare   (after it)
// Files go to test-results/ (git-ignored) because they show a real storefront.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const mode = process.argv[2];
if (!['capture', 'compare'].includes(mode)) { console.error('Usage: capture | compare'); process.exit(2); }
const base = process.env.HAVEN_TEST_BASE_URL || 'http://127.0.0.1:39872';
const tenant = process.env.HAVEN_TEST_TENANT || '87ff4f88-91bb-4031-b263-0b66832edda0';
const dir = path.join('test-results', 'storefront-baseline');
const layouts = ['prestige', 'luxury', 'modern', 'minimal', 'corporate'];
const views = ['', 'properties', 'detail', 'services', 'about', 'neighborhoods', 'faq', 'contact', 'testimonials', 'blog', 'article&post=1', 'projects', 'privacy', 'favorites'];

// Signed URLs, build hashes and generated ids change on every request.
const normalise = (html) => html
  .replace(/\?token=[^"'&)\s]+/g, '?token=X')
  .replace(/<script[\s\S]*?<\/script>/g, '')
  .replace(/<!-- -->/g, '') // React's separators between two adjacent texts
  .replace(/\$ACTION_[^"]*"[^>]*value="[^"]*"/g, '$ACTION"')
  .replace(/<option value="([^"]*)">\1<\/option>/g, '<option>$1<\/option>') // an explicit value equal to the label
  .replace(/_R_[a-z0-9]+_/gi, '_R_');

(async () => {
  if (mode === 'capture') fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const failures = [];
  let checks = 0;
  // Markup must match exactly. Screenshots go through a pixel comparison, because
  // image decoding and text smoothing vary slightly between two identical runs.
  const TOLERANCE = 0.0005; // share of visibly different pixels
  const comparer = await browser.newPage();
  const difference = (before, after) => comparer.evaluate(async ([a, b]) => {
    const load = async (data) => createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob());
    const [one, two] = await Promise.all([load(a), load(b)]);
    if (one.width !== two.width || one.height !== two.height) return 1;
    const pixels = (image) => { const c = new OffscreenCanvas(image.width, image.height).getContext('2d'); c.drawImage(image, 0, 0); return c.getImageData(0, 0, image.width, image.height).data; };
    const x = pixels(one), y = pixels(two);
    let changed = 0;
    for (let i = 0; i < x.length; i += 4) if (Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2])) > 24) changed++;
    return changed / (x.length / 4);
  }, [before.toString('base64'), after.toString('base64')]);
  let worst = 0;
  const check = async (name, value) => {
    const file = path.join(dir, name);
    checks++;
    if (mode === 'capture') return fs.writeFileSync(file, value);
    if (!fs.existsSync(file)) return failures.push(name + ' (missing baseline)');
    const before = fs.readFileSync(file);
    if (before.equals(Buffer.from(value)) || (name.endsWith('.html') && normalise(before.toString()) === value)) return;
    const ratio = name.endsWith('.png') ? await difference(before, value) : 1;
    worst = Math.max(worst, ratio);
    if (ratio > TOLERANCE) { failures.push(`${name} (${(ratio * 100).toFixed(3)} %)`); fs.writeFileSync(path.join(dir, 'new-' + name), value); }
  };
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ locale: 'fr-FR', viewport: { width, height: 900 }, reducedMotion: 'reduce' });
      await page.route(/\.mp4/, (route) => route.abort()); // a playing video is never pixel-stable
      let detail = '';
      for (const view of views) {
        if (view === 'detail') {
          if (!detail) { console.log('No published listing: detail view skipped.'); continue; }
          await page.goto(new URL(detail, base).href, { waitUntil: 'networkidle' });
        } else await page.goto(`${base}/vitrine/${tenant}${view ? '?view=' + view : ''}`, { waitUntil: 'networkidle' });
        if (view === 'properties') detail = await page.locator('.hw-property a').first().getAttribute('href').catch(() => '');
        const label = view.replace(/\W.*/, '') || 'home';
        await check(`${label}-${width}.html`, normalise(await page.locator('#app').evaluate((node) => node.outerHTML)));
        await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' });
        for (const layout of layouts) {
          await page.locator('#app').evaluate((node, name) => { node.dataset.havenLayout = name; }, layout);
          await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((image) => image.decode().catch(() => {}))]));
          await page.waitForTimeout(150);
          await check(`${label}-${layout}-${width}.png`, await page.screenshot({ fullPage: true }));
        }
      }
      await page.close();
    }
  } finally { await browser.close(); }
  if (failures.length) { console.error(`FAIL: ${failures.length}/${checks} differ\n` + failures.join('\n')); process.exitCode = 1; }
  else console.log(mode === 'capture' ? `Baseline saved: ${checks} files.` : `PASS: ${checks} files match the baseline (largest visual difference: ${(worst * 100).toFixed(4)} %).`);
})().catch((error) => { console.error(error); process.exitCode = 1; });
