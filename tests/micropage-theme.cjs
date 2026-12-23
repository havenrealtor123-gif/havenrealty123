// node tests/micropage-theme.cjs — the palettes stay readable on every model,
// even with the worst possible custom colours, and unsafe values never get through.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const load = { exports: {} };
new Function('module', 'exports', ts.transpileModule(fs.readFileSync('src/core/micropage-theme.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(load, load.exports);
const { PALETTES, FONTS, colorVars, contrast, sanitizeTheme, themeVars } = load.exports;
module.exports = load.exports;
if (require.main !== module) return;
const LAYOUTS = ['essentiel', 'immersion', 'carnet', 'riviera', 'mosaique'];

// [text, ground, minimum] for each model, as used in micropage.css.
const common = [['ink', 'bg', 7], ['ink', 'card', 7], ['soft', 'bg', 4.5], ['soft', 'card', 4.5], ['on', 'main', 4.5], ['bar-ink', 'bar', 4.5], ['bar-on', 'bar-main', 4.5], ['main', 'card', 4.5], ['main', 'tint', 4]];
const own = {
  essentiel: [['tag-ink', 'tag', 4.5], ['star', 'card', 3], ['#ffffff', 'send', 4.5]],
  immersion: [['tag-ink', 'tag', 4.5], ['fig-on', 'fig', 4.5], ['#ffffff', 'send', 4.5], ['ink', 'tint', 4.5]],
  carnet: [['tag-ink', 'tag', 4.5], ['star', 'bg', 3], ['#ffffff', 'send', 4.5]],
  riviera: [['#ffffff', 'main', 4.5], ['lead', 'main', 4.5], ['#ffffff', 'chip', 4.5], ['lemon-ink', 'lemon', 4.5], ['ink', 'wash', 4.5], ['soft', 'wash', 4.5], ['soft', 'tint', 4.5]],
  mosaique: ['lilac', 'tang', 'sun', 'pink', 'card-2', 'card-3'].map((tile) => ['ink', tile, 4.5]).concat([['soft', 'card-2', 4.5], ['soft', 'card-3', 4.5], ['lilac', 'ink', 4.5]]),
};
const check = (name, colors) => {
  for (const layout of LAYOUTS) {
    const vars = colorVars(layout, colors), value = (key) => (key.startsWith('#') ? key : vars[`--${key}`]);
    for (const [text, ground, least] of [...common, ...own[layout]]) assert.ok(contrast(value(text), value(ground)) >= least - 0.01, `${name}, ${layout}: ${text} ${value(text)} sur ${ground} ${value(ground)} = ${contrast(value(text), value(ground)).toFixed(2)}`);
  }
};
assert.equal(PALETTES.length, 10);
for (const palette of PALETTES) check(palette.name, palette);
console.log('PASS: 10 palettes × 5 models, every text readable.');
const steps = ['00', '80', 'ff'], cube = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => `#${r}${g}${b}`)));
for (const primary of cube) for (const secondary of cube) for (const accent of cube) check(`${primary} ${secondary} ${accent}`, { primary, secondary, accent });
console.log(`PASS: ${cube.length ** 3} extreme custom palettes × 5 models, every text readable.`);

const none = { palette: '', primary: '', secondary: '', accent: '', font: '' };
for (const raw of [undefined, null, 'x', [], {}, { palette: 'custom', primary: 'red;}' }, { palette: 'custom', primary: '#12345', secondary: '#ffffff', accent: '#000000' }, { palette: 'inconnue', font: 'x);' }]) assert.deepEqual(sanitizeTheme(raw), none);
assert.equal(sanitizeTheme({ palette: 'ocean', primary: '#ffffff' }).primary, PALETTES[0].primary);
for (const layout of LAYOUTS) assert.deepEqual(themeVars(layout, none), {});
const fonts = fs.readFileSync('src/app/vitrine/[tenant]/micropage-fonts.ts', 'utf8');
for (const font of FONTS) for (const name of [font.head, font.body]) assert.ok(fonts.includes(`'--font-mp-${name}'`), name);
console.log(`PASS: unsafe values ignored, original look untouched without a choice, ${FONTS.length} fonts declared.`);
