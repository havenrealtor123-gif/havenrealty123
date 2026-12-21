import JSZip from 'jszip';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { TemplatePackage } from './package';
import { defaultDesign } from './package';

const sourceFiles = [
  'assets/css/style.css', 'assets/js/platform.js', 'assets/js/app.js',
  'assets/website/site.css', 'assets/website/site.js', 'assets/website/templates.css',
  'assets/website/architecture.svg', 'assets/website/hero-poster.png', 'assets/website/hero.mp4',
];

const pageNames = ['home', 'properties', 'detail', 'about', 'services', 'contact', 'blog'];
const defaultPages = Object.fromEntries(pageNames.map(name => [name, { title: '', intro: '' }]));

/** Keep downloaded archives consistent with the identity assigned during import. */
export async function renameTemplateArchive(buffer: Buffer, pkg: TemplatePackage) {
  const zip = await JSZip.loadAsync(buffer);
  zip.file('haven-template.json', JSON.stringify(pkg, null, 2));
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export async function buildTemplateArchive(pkg: TemplatePackage): Promise<Buffer> {
  const zip = new JSZip();
  for (const name of sourceFiles) zip.file(name, await readFile(path.join(process.cwd(), 'public', name)));
  zip.file('haven-template.json', JSON.stringify(pkg, null, 2));
  zip.file('pages.json', JSON.stringify(pkg.design.pages ?? defaultPages, null, 2));
  zip.file('assets/website/custom.css', pkg.design.customCss ?? '/* Vos styles personnalisés. Les formulaires CRM restent gérés par HAVEN. */\n');
  zip.file('index.html', '<!doctype html><html lang="fr"><meta charset="utf-8"><title>Haven Website</title><script>location.replace("public-preview.html?tenant=morgan&demo=1")</script><a href="public-preview.html?tenant=morgan&demo=1">Ouvrir le site</a></html>');
  let html = await readFile(path.join(process.cwd(), 'public/public-preview.html'), 'utf8');
  html = html.replace('<script defer src="/assets/website/site.js"></script>', '<link rel="stylesheet" href="assets/website/custom.css"><script defer src="assets/website/site.js"></script>');
  html = html.replaceAll('href="/assets/', 'href="assets/').replaceAll('src="/assets/', 'src="assets/');
  zip.file('public-preview.html', html);
  zip.file('README.md', `# ${pkg.name} — modèle HAVEN complet\n\n## Voir le site localement\n\nDécompressez l’archive. Lancez un serveur local dans ce dossier (par exemple Live Server dans VS Code ou \`py -m http.server 8080\`), puis ouvrez http://localhost:8080/. Le site de démonstration utilise des annonces fictives.\n\n## Modifier\n\n- \`haven-template.json\` : identité, rendu de base et réglages du modèle.\n- \`pages.json\` : titres et introductions des pages.\n- \`assets/website/custom.css\` : styles supplémentaires appliqués après les styles de base.\n- \`assets/website/hero.mp4\`, \`hero-poster.png\` et \`architecture.svg\` : médias du modèle.\n- Les autres fichiers HTML, CSS et JS sont inclus pour que le site se lance en local et pour consultation. Les changements apportés à ces scripts partagés ne sont pas exécutés sur la vitrine HAVEN après import : celle-ci conserve les données, formulaires et contrôles du CRM.\n\n## Réimporter\n\nCompressez le contenu du dossier à la racine d’un fichier ZIP, puis importez-le depuis HAVEN Admin. Une nouvelle version brouillon sera créée. Les sites déjà publiés ne changent pas automatiquement.\n`);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

export async function readTemplateArchive(buffer: Buffer, filename = 'modele.zip') {
  const zip = await JSZip.loadAsync(buffer, { checkCRC32: true });
  const entries = Object.values(zip.files);
  if (entries.length > 80 || entries.some(entry => entry.name.startsWith('/') || entry.name.includes('..') || entry.name.includes('\\'))) throw new Error('Archive invalide.');
  const required = ['index.html', 'public-preview.html', 'assets/website/site.css', 'assets/website/site.js'];
  if (required.some(name => !zip.file(name))) throw new Error('Le ZIP ne contient pas tous les fichiers HAVEN requis.');
  const text = async (name: string, limit: number) => {
    const value = await zip.file(name)!.async('string');
    if (value.length > limit) throw new Error(`${name} est trop volumineux.`);
    return value;
  };
  const legacy = !zip.file('haven-template.json');
  const id = filename.replace(/\.zip$/i, '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'modele-importe';
  const manifest = legacy ? { format: 'haven-template-v1', id, name: filename.replace(/\.zip$/i, '').replace(/[_-]+/g, ' ').slice(0, 60), description: 'Modèle importé depuis une archive HAVEN', renderer: 'prestige', minimumPlan: 'Standard', sectionOrder: [], design: defaultDesign('prestige') }
    : JSON.parse(await text('haven-template.json', 20_000));
  const pages = zip.file('pages.json') ? JSON.parse(await text('pages.json', 40_000)) as Record<string, { title: string; intro: string }> : defaultPages;
  if (!pages || typeof pages !== 'object' || Object.entries(pages).some(([key, value]) => !pageNames.includes(key) || !value || typeof value.title !== 'string' || value.title.length > 120 || typeof value.intro !== 'string' || value.intro.length > 600)) throw new Error('pages.json est invalide.');
  const customCss = [
    await text('assets/website/site.css', 90_000),
    zip.file('assets/website/templates.css') ? await text('assets/website/templates.css', 50_000) : '',
    zip.file('assets/website/custom.css') ? await text('assets/website/custom.css', 60_000) : '',
  ].join('\n');
  if (/@import|<\/style|expression\s*\(|url\s*\(\s*['"]?\s*(?:javascript:|data:)/i.test(customCss)) throw new Error('Le CSS contient une ressource non autorisée.');
  const assets: Record<string, Buffer> = {};
  for (const [name, max] of [['assets/website/hero.mp4', 10_000_000], ['assets/website/hero-poster.png', 5_000_000], ['assets/website/architecture.svg', 1_000_000]] as const) {
    const file = zip.file(name);
    if (file) {
      const data = await file.async('nodebuffer');
      if (data.length > max) throw new Error(`${name} est trop volumineux.`);
      assets[name] = data;
    }
  }
  if (legacy) {
    zip.file('haven-template.json', JSON.stringify(manifest, null, 2));
    zip.file('pages.json', JSON.stringify(pages, null, 2));
    zip.file('assets/website/custom.css', '/* Styles personnalisés */\n');
  }
  const normalized = legacy ? await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }) : buffer;
  return { manifest, pages, customCss, assets, normalized };
}
