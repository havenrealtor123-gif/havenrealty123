/**
 * Seed 10 demo house listings (type "Maison") into a tenant — idempotent and
 * re-runnable — with 3 photos each uploaded to Storage, so the CRM "Propriétés"
 * page and the public storefront (/vitrine/[tenant]) have realistic data.
 *
 * Run:   node --env-file=.env.local scripts/seed-test-houses.mjs [tenantId]
 * Clean: node --env-file=.env.local scripts/seed-test-houses.mjs [tenantId] --clean
 *
 * The tenant defaults to HAVEN_SEED_TENANT, then to the first positional arg,
 * then to the "alfaissaga" workspace below. The listings use fixed text ids
 * (test-maison-01…10) and are upserted, and any older rows that merely match a
 * seed address/city (e.g. created by an ad-hoc insert) are cleaned up first, so
 * the tenant ends with exactly these ten. Photos are public images (Unsplash,
 * with a picsum fallback) stored at <tenant>/properties/<id>/0N.jpg; the vitrine
 * signs them at request time. These are test rows: --clean removes them (DB +
 * Storage) to restore an empty workspace.
 */
import { createClient } from '@supabase/supabase-js';

const DEFAULT_TENANT = '46323c50-f4c1-4153-988e-f4c233b1aae2'; // "Mon espace Haven" (alphadiallo6622)
const BUCKET = 'haven-media';
const CLEAN = process.argv.includes('--clean');
const TENANT = process.env.HAVEN_SEED_TENANT || process.argv.find((a, i) => i >= 2 && !a.startsWith('--')) || DEFAULT_TENANT;

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const HOUSES = [
  { id: 'test-maison-01', address: '12 rue des Lilas', city: 'Lyon', state: 'Rhône', zip: '69003', transaction: 'Vente', price: 489000, surface: 142, bedrooms: 4, baths: 2, description: "Belle maison familiale rénovée avec jardin clos, cuisine ouverte et garage. Proche écoles et transports." },
  { id: 'test-maison-02', address: '8 impasse du Clos Fleuri', city: 'Bordeaux', state: 'Gironde', zip: '33000', transaction: 'Vente', price: 615000, surface: 168, bedrooms: 5, baths: 3, description: "Maison de maître en pierre, hauts plafonds, cheminée d'époque et terrasse plein sud. Quartier recherché." },
  { id: 'test-maison-03', address: '25 avenue des Platanes', city: 'Toulouse', state: 'Haute-Garonne', zip: '31400', transaction: 'Vente', price: 372000, surface: 110, bedrooms: 3, baths: 2, description: "Maison contemporaine lumineuse, plain-pied, avec piscine et terrain paysager de 500 m²." },
  { id: 'test-maison-04', address: '3 chemin de la Source', city: 'Nantes', state: 'Loire-Atlantique', zip: '44300', transaction: 'Vente', price: 298000, surface: 95, bedrooms: 3, baths: 1, description: "Charmante maison de ville avec petit jardin, idéale premier achat. Travaux de rafraîchissement à prévoir." },
  { id: 'test-maison-05', address: '47 boulevard Victor Hugo', city: 'Nice', state: 'Alpes-Maritimes', zip: '06000', transaction: 'Vente', price: 845000, surface: 185, bedrooms: 5, baths: 3, description: "Villa provençale avec vue mer, oliviers centenaires et piscine chauffée. Prestation haut de gamme." },
  { id: 'test-maison-06', address: '16 rue du Moulin', city: 'Rennes', state: 'Ille-et-Vilaine', zip: '35000', transaction: 'Location', price: 1450, surface: 88, bedrooms: 3, baths: 1, description: "Maison de ville à louer, cuisine équipée, buanderie et cour privative. Disponible immédiatement." },
  { id: 'test-maison-07', address: '9 allée des Cèdres', city: 'Strasbourg', state: 'Bas-Rhin', zip: '67000', transaction: 'Vente', price: 528000, surface: 156, bedrooms: 4, baths: 2, description: "Maison alsacienne à colombages entièrement restaurée, combles aménagés et cave voûtée." },
  { id: 'test-maison-08', address: '31 rue de la Fontaine', city: 'Montpellier', state: 'Hérault', zip: '34000', transaction: 'Vente', price: 412000, surface: 128, bedrooms: 4, baths: 2, description: "Maison récente aux normes RT2012, panneaux solaires, garage double et grand séjour sur jardin." },
  { id: 'test-maison-09', address: "5 place de l'Église", city: 'Aix-en-Provence', state: 'Bouches-du-Rhône', zip: '13100', transaction: 'Vente', price: 735000, surface: 174, bedrooms: 5, baths: 3, description: "Bastide de caractère au calme, vastes pièces de réception, pool house et terrain arboré d'un hectare." },
  { id: 'test-maison-10', address: '22 rue des Vignes', city: 'Dijon', state: "Côte-d'Or", zip: '21000', transaction: 'Location', price: 1180, surface: 76, bedrooms: 2, baths: 1, description: "Petite maison de charme avec jardinet, poêle à bois et stationnement. Idéale couple ou télétravail." },
];

// Stable Unsplash CDN photo ids (house exteriors + interiors), public images.
const PHOTO_IDS = [
  '1568605114967-8130f3a36994', '1570129477492-45c003edd2be', '1512917774080-9991f1c4c750',
  '1600596542815-ffad4c1539a9', '1600585154340-be6161a56a0c', '1600607687939-ce8a6c25118c',
  '1600566753086-00f18fb6b3ea', '1600210492486-724fe5c67fb0', '1580587771525-78b9dba3b914',
  '1576941089067-2de3c901e126', '1613977257363-707ba9348227', '1613490493576-7fde63acd811',
  '1583608205776-bfd35f0d9f83', '1512915922686-57c11dde9b6b', '1600047509807-ba8f99d2cdde',
];

const photoCache = new Map();
async function grab(photoId) {
  if (photoCache.has(photoId)) return photoCache.get(photoId);
  const ua = { 'User-Agent': 'haven-seed/1.0' };
  let r = await fetch(`https://images.unsplash.com/photo-${photoId}?auto=format&fit=crop&w=1400&q=80`, { headers: ua });
  if (!r.ok) r = await fetch(`https://picsum.photos/seed/haven-${photoId}/1400/900`, { headers: ua }); // reliable fallback
  if (!r.ok) throw new Error(`photo ${photoId}: HTTP ${r.status}`);
  const bytes = Buffer.from(await r.arrayBuffer());
  photoCache.set(photoId, bytes);
  return bytes;
}

/** Remove every photo under a property's Storage folder. */
async function clearPhotos(id) {
  const prefix = `${TENANT}/properties/${id}`;
  const { data: files } = await db.storage.from(BUCKET).list(prefix, { limit: 100 });
  const paths = (files ?? []).filter((f) => f.id !== null).map((f) => `${prefix}/${f.name}`);
  if (paths.length) await db.storage.from(BUCKET).remove(paths);
}

/** Delete the seed listings (and any stray rows matching a seed address/city),
 *  with their Storage photos. Returns the ids removed. */
async function cleanup() {
  const { data: existing, error } = await db
    .from('properties')
    .select('id,address,city')
    .eq('tenant_id', TENANT);
  if (error) throw new Error(`read: ${error.message}`);
  const pairs = new Set(HOUSES.map((h) => `${h.address}|${h.city}`));
  const ids = new Set(HOUSES.map((h) => h.id));
  const toRemove = (existing ?? []).filter((p) => ids.has(p.id) || pairs.has(`${p.address}|${p.city}`));
  for (const p of toRemove) await clearPhotos(p.id);
  if (toRemove.length) {
    const { error: delErr } = await db.from('properties').delete().eq('tenant_id', TENANT).in('id', toRemove.map((p) => p.id));
    if (delErr) throw new Error(`delete: ${delErr.message}`);
  }
  return toRemove.map((p) => p.id);
}

async function run() {
  const tenant = await db.from('tenants').select('name,active').eq('id', TENANT).maybeSingle();
  if (tenant.error) throw new Error(`tenant lookup: ${tenant.error.message}`);
  if (!tenant.data) throw new Error(`tenant ${TENANT} not found`);
  console.log(`Tenant ${TENANT} — "${tenant.data.name}" (active=${tenant.data.active})`);

  const removed = await cleanup();
  if (removed.length) console.log(`Cleaned up ${removed.length} existing seed row(s).`);
  if (CLEAN) { console.log('Clean complete.'); return; }

  const now = new Date().toISOString();
  const rows = HOUSES.map((h) => ({
    tenant_id: TENANT, id: h.id, type: 'Maison', status: 'Actif', published: true,
    address: h.address, city: h.city, state: h.state, zip: h.zip,
    transaction: h.transaction, price: h.price, surface: h.surface, bedrooms: h.bedrooms, baths: h.baths,
    description: h.description, history: [{ text: 'Bien créé (donnée de test)', at: now }],
  }));
  const ins = await db.from('properties').upsert(rows, { onConflict: 'tenant_id,id' });
  if (ins.error) throw new Error(`upsert: ${ins.error.message}`);
  console.log(`Upserted ${rows.length} houses.`);

  let cursor = 0;
  for (const h of HOUSES) {
    for (let n = 1; n <= 3; n++) {
      const bytes = await grab(PHOTO_IDS[cursor % PHOTO_IDS.length]);
      cursor++;
      const path = `${TENANT}/properties/${h.id}/${String(n).padStart(2, '0')}.jpg`;
      const up = await db.storage.from(BUCKET).upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
      if (up.error) throw new Error(`upload ${path}: ${up.error.message}`);
    }
    console.log(`  ✓ ${h.city} — ${h.address}: 3 photos`);
  }

  const { count } = await db.from('properties').select('id', { count: 'exact', head: true }).eq('tenant_id', TENANT);
  console.log(`\nVerification — properties in tenant: ${count}`);
  console.log('Seed complete.');
}

run().catch((e) => { console.error(e.message); process.exit(1); });
