// node tests/languages.cjs — language detection, unit conversion, and a complete
// dictionary: every text the public sites pass to `tr` must have an English version.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const load = { exports: {} };
new Function('module', 'exports', ts.transpileModule(fs.readFileSync('src/core/i18n.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(load, load.exports);
const { EN, pickLang, translate, formatSurface, formatPrice } = load.exports;
module.exports = load.exports;
if (require.main !== module) return;

for (const [header, lang] of [['fr-FR,fr;q=0.9,en;q=0.8', 'fr'], ['en-US,en;q=0.9', 'en'], ['de-DE,de;q=0.9', 'en'], ['de,fr;q=0.8,en;q=0.5', 'fr'], ['en;q=0.5,fr;q=0.9', 'fr'], ['es,en;q=0.8,fr;q=0.2', 'en'], ['fr;q=0,en', 'en'], ['', 'fr'], [null, 'fr'], ['*', 'fr']]) assert.equal(pickLang(header), lang, String(header));
console.log('PASS: browser language (French, English, English for any other language).');

assert.equal(formatSurface(76, 'm²', 'fr'), '76 m²');
assert.equal(formatSurface(76, 'm²', 'en'), '818 SQ FT');
assert.equal(formatSurface(1418, 'ft²', 'en'), '1,418 SQ FT');
assert.equal(formatSurface(1418, 'ft²', 'fr'), '132 m²');
assert.equal(formatPrice(250000, 'EUR', 'en'), '€250,000');
assert.match(formatPrice(45000000, 'XOF', 'en'), /^45,000,000 FCFA$/);
console.log('PASS: surfaces converted both ways, prices keep the agent’s currency.');

const folder = 'src/app/vitrine/[tenant]';
const missing = [];
let count = 0;
for (const file of fs.readdirSync(folder, { recursive: true }).filter((name) => /\.tsx?$/.test(name))) {
  const source = ts.createSourceFile(file, fs.readFileSync(path.join(folder, file), 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const need = (node) => {
    if (ts.isStringLiteral(node)) { count++; if (!Object.hasOwn(EN, node.text)) missing.push(`${file}: ${node.text}`); }
    else if (ts.isConditionalExpression(node)) { need(node.whenTrue); need(node.whenFalse); }
  };
  (function visit(node) {
    if (ts.isCallExpression(node) && ['tr', 'translate', 'translator(props.lang)'].includes(node.expression.getText())) need(node.arguments[node.expression.getText() === 'translate' ? 1 : 0]);
    ts.forEachChild(node, visit);
  })(source);
}
// Texts kept in constants and translated when displayed.
for (const file of ['page.tsx', 'micropage-actions.ts']) {
  const source = ts.createSourceFile(file, fs.readFileSync(path.join(folder, file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  (function visit(node) {
    const inConstant = ts.isStringLiteral(node) && (() => { for (let p = node.parent; p; p = p.parent) if (ts.isVariableDeclaration(p)) return ['HERO_COPY', 'DEFAULT_H1', 'DEFAULT_SUB', 'PLACEHOLDER_TAGLINE', 'SERVICES', 'REVIEWS', 'ARTICLES', 'FAQ', 'SENT'].includes(p.name.getText()); return false; })();
    const failed = ts.isStringLiteral(node) && ts.isCallExpression(node.parent) && node.parent.expression.getText() === 'fail';
    if ((inConstant || failed) && !/^(home|search|building|dollar)$/.test(node.text)) { count++; if (!Object.hasOwn(EN, node.text)) missing.push(`${file}: ${node.text}`); }
    ts.forEachChild(node, visit);
  })(source);
}
const problems = fs.readFileSync('src/lib/mls/market.ts', 'utf8').match(/PROBLEMS[^]*?\n\};/)[0];
for (const [, text] of problems.matchAll(/(?:with|without): '([^']+)'/g)) { count++; if (!Object.hasOwn(EN, text)) missing.push(`market.ts: ${text}`); }
assert.deepEqual(missing, []);
for (const [fr, en] of Object.entries(EN)) assert.deepEqual([...en.matchAll(/\{\w+\}/g)].map(String).sort(), [...fr.matchAll(/\{\w+\}/g)].map(String).sort(), fr);
assert.equal(translate('en', 'Texte écrit par un agent'), 'Texte écrit par un agent');
console.log(`PASS: ${count} texts used by the public sites are all translated; agent texts are left as written.`);
