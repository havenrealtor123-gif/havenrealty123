// node tests/listing-search.cjs — the search rules of the micropages: reading the
// address, filters, sorting, units, hidden addresses. No network, no browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const cache = {};
const load = (name) => cache[name] ??= (() => {
  const m = { exports: {} };
  new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(`src/core/${name}.ts`, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(m, m.exports, (p) => load(p.replace('./', '')));
  return m.exports;
})();
const { readCriteria, writeCriteria, searchListings, filterCount, FEATURES, readZone, writeZone, inZone, simplify } = load('listing-search');
const { EN, shortPrice } = load('i18n');

const home = (id, p) => ({ id, title: '', address: null, city: 'Columbus', neighborhood: '', state: 'OH', zip: null, transaction: 'Vente', type: 'Maison', price: 300000, surface: 1500, rooms: null, bedrooms: 3, baths: 2, description: '', location_mode: 'exact', latitude: null, longitude: null, features: [], ...p });
const all = [
  home('a', { address: '12 Main Street', zip: '43215', price: 450000, features: ['piscine', 'garage'] }),
  home('b', { type: 'Condo', neighborhood: 'Évry Côté Sud', price: 200000, bedrooms: 1, baths: 1.5, surface: 700, features: ['garage'] }),
  home('c', { transaction: 'Location', price: 1500, city: 'Dublin', surface: null, bedrooms: null }),
  home('d', { type: 'Terrain', price: 90000, bedrooms: 3, baths: 2, surface: 9000 }),
  home('e', { location_mode: 'area', neighborhood: 'German Village', price: 900000, bedrooms: 5, baths: 4, surface: 4000 }),
];
const ids = (query, unit = 'ft²', lang = 'en') => searchListings(all, readCriteria(query), unit, lang).map((p) => p.id).join('');

for (const [query, expected] of [
  [{}, 'abcde'], [{ transaction: 'Location' }, 'c'], [{ transaction: 'Vente', type: 'Condo' }, 'b'],
  [{ lieu: 'columbus' }, 'abde'], [{ lieu: '43215' }, 'a'], [{ lieu: '12 main st' }, 'a'], [{ lieu: 'Columbus, OH 43215' }, 'a'], [{ lieu: 'evry COTE' }, 'b'], [{ lieu: 'ain' }, ''], [{ lieu: '!!!' }, ''],
  [{ prix_min: '200000', prix_max: '450000' }, 'ab'], [{ prix_max: '450,000' }, 'abcd'], [{ prix_min: '5', prix_max: '1' }, ''], [{ prix_min: '-4', prix_max: 'x' }, 'abcde'],
  [{ chambres: '3' }, 'ae'], [{ bains: '2' }, 'ace'], [{ chambres: '99' }, 'abcde'], [{ surface: '1500' }, 'ade'],
  [{ equip: 'garage' }, 'ab'], [{ equip: ['garage', 'piscine'] }, 'a'], [{ equip: 'inconnu' }, 'abcde'],
  [{ tri: 'prix-asc' }, 'cdbae'], [{ tri: 'prix-desc' }, 'eabdc'], [{ tri: 'surface' }, 'deabc'], [{ tri: 'zzz', transaction: 'x', type: 'y' }, 'abcde'],
]) assert.equal(ids(query), expected, JSON.stringify(query));
console.log('PASS: filters, places, prices, sorting; unknown values are ignored.');

assert.equal(ids({ surface: '139' }, 'ft²', 'fr'), 'ade'); // 1 500 ft² are shown as 139 m²
assert.equal(ids({ surface: '16146' }, 'm²', 'en'), 'ade'); // 1 500 m² are shown as 16,146 SQ FT
console.log('PASS: the minimum surface is in the unit the visitor sees.');

const full = { transaction: 'Vente', lieu: 'Évry & co', type: 'Condo', prix_min: '1', prix_max: '9', chambres: '2', bains: '1', surface: '50', equip: ['piscine', 'neuf'], tri: 'prix-asc', zone: '40_-83.1_40_-82.9_39.9_-83' };
const again = Object.fromEntries(Object.entries(full).map(([key]) => [key, writeCriteria(readCriteria(full)).filter(([k]) => k === key).map(([, v]) => v)]));
assert.deepEqual(readCriteria(again), readCriteria(full));
assert.equal(filterCount(readCriteria(full)), 11); assert.deepEqual(writeCriteria(readCriteria({})), []);
console.log('PASS: criteria survive a round trip through the address.');

const L = [[0, 0], [0, 10], [5, 10], [5, 5], [10, 5], [10, 0]]; // an L: its missing corner is outside
for (const [point, expected] of [[[2, 2], true], [[2, 9], true], [[9, 2], true], [[8, 8], false], [[-1, 5], false], [[5, 11], false]]) for (const outline of [L, [...L].reverse()]) assert.equal(inZone(point, outline), expected, String(point));
assert.equal(inZone([1, 1], [[0, 0], [0, 10], [10, 10], [10, 0], [0, 0], [0, 3], [3, 3], [3, 0]]), true); // the stroke went past its start
for (const bad of ['', '1_2_3_4', '1_2_3_4_5', '91_0_1_1_2_2', '1_181_1_1_2_2', 'a_b_c_d_e_f', '1e9_0_1_1_2_2', '1_1_'.repeat(400), Array(82).fill('1').join('_')]) assert.deepEqual(readZone(bad), [], bad.slice(0, 20));
const round = Array.from({ length: 900 }, (_, i) => [200 + 150 * Math.cos(i / 143.2), 200 + 150 * Math.sin(i / 143.2)]), few = simplify(round);
assert.ok(few.length >= 8 && few.length <= 30, few.length); assert.ok(inZone([200, 200], few) && inZone([200, 335], few) && !inZone([200, 360], few));
assert.equal(readZone(writeZone(few.map(([a, b]) => [a / 10, b / 10]))).length, few.length);
const line = Array.from({ length: 50 }, (_, i) => [i, 0]); assert.equal(simplify([...line, ...line.map(([x]) => [49 - x, 1])]).length < 6, true); assert.deepEqual(simplify([[1, 1]]), [[1, 1]]);
const put = (id, p) => home(id, { latitude: 39.96, longitude: -83, ...p }), placed = [put('in'), put('out', { latitude: 41 }), put('area', { location_mode: 'area' }), home('none', {})];
assert.deepEqual(searchListings(placed, readCriteria({ zone: '40_-83.1_40_-82.9_39.9_-82.9_39.9_-83.1' }), 'ft²', 'en').map((p) => p.id), ['in', 'area']);
assert.equal(searchListings(placed, readCriteria({ zone: 'x' }), 'ft²', 'en').length, 4);
console.log('PASS: drawn zone: inside, outside, unreadable, simplified.');

const sql = fs.readFileSync('supabase/migrations/20261225000100_property_search.sql', 'utf8');
assert.deepEqual([.../array\[([^\]]+)\]/.exec(sql)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]), FEATURES.map((f) => f.code));
for (const f of FEATURES) assert.ok(EN[f.label], f.label);
assert.equal(shortPrice(1250000, 'USD', 'en'), '$1.25M'); assert.match(shortPrice(2500000000, 'XOF', 'fr'), /^2,5\sMd FCFA$/); assert.equal(shortPrice(1500, 'USD', 'en'), '$1,500'); assert.equal(shortPrice(449900, 'USD', 'en'), '$449.9K');
console.log('PASS: features match the database, short prices for the map.');
