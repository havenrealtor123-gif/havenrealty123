export type TemplateDesign = {
  accent: string; background: string; foreground: string; surface: string;
  font: 'Georgia' | 'Arial' | 'Trebuchet MS' | 'Times New Roman' | 'Verdana';
  radius: number; heroAlign: 'left' | 'center';
  customCss?: string;
  pages?: Record<string, { title: string; intro: string }>;
  archivePath?: string;
  heroVideoUrl?: string;
  heroPosterUrl?: string;
};

export type TemplatePackage = {
  format: 'haven-template-v1'; id: string; name: string; description: string;
  renderer: 'prestige' | 'luxury' | 'modern' | 'minimal' | 'corporate';
  minimumPlan: 'Standard' | 'Premium' | 'Team'; sectionOrder: string[];
  design: TemplateDesign;
};

export function defaultDesign(renderer: TemplatePackage['renderer']): TemplateDesign {
  const palettes: Record<TemplatePackage['renderer'], [string, string, string, string]> = {
    prestige: ['#b78d48', '#fffaf2', '#243047', '#ffffff'],
    luxury: ['#e5bc7b', '#171412', '#f6ead8', '#211d19'],
    modern: ['#2060db', '#eef5ff', '#122d55', '#ffffff'],
    minimal: ['#765745', '#faf8f3', '#35312b', '#f6f1e8'],
    corporate: ['#287665', '#f0f7f5', '#142d37', '#ffffff'],
  };
  const [accent, background, foreground, surface] = palettes[renderer];
  return { accent, background, foreground, surface, font: renderer === 'luxury' || renderer === 'minimal' ? 'Georgia' : 'Arial', radius: renderer === 'modern' ? 12 : 4, heroAlign: renderer === 'prestige' ? 'center' : 'left' };
}

const colors = /^#[0-9a-f]{6}$/i;
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const renderers = ['prestige', 'luxury', 'modern', 'minimal', 'corporate'];
const plans = ['Standard', 'Premium', 'Team'];
const fonts = ['Georgia', 'Arial', 'Trebuchet MS', 'Times New Roman', 'Verdana'];
const sections = ['services', 'about', 'figures', 'listings', 'areas', 'process', 'benefits', 'reviews', 'journal'];

export function validatePackage(value: unknown): TemplatePackage {
  const p = value as TemplatePackage;
  const d = p?.design;
  if (p?.format !== 'haven-template-v1' || !slug.test(p.id) || p.id.length > 60 ||
      !p.name?.trim() || p.name.length > 60 || !p.description?.trim() || p.description.length > 160 ||
      !renderers.includes(p.renderer) || !plans.includes(p.minimumPlan) ||
      !Array.isArray(p.sectionOrder) || p.sectionOrder.length > sections.length ||
      new Set(p.sectionOrder).size !== p.sectionOrder.length || p.sectionOrder.some(s => !sections.includes(s)) ||
      !d || ![d.accent, d.background, d.foreground, d.surface].every(c => colors.test(c)) ||
      !fonts.includes(d.font) || !Number.isInteger(d.radius) || d.radius < 0 || d.radius > 40 ||
      !['left', 'center'].includes(d.heroAlign)) throw new Error('Fichier de modÃ¨le invalide. VÃ©rifiez le format et les valeurs du design.');
  return {
    format: 'haven-template-v1', id: p.id, name: p.name.trim(), description: p.description.trim(),
    renderer: p.renderer, minimumPlan: p.minimumPlan, sectionOrder: p.sectionOrder,
    design: { accent: d.accent, background: d.background, foreground: d.foreground, surface: d.surface, font: d.font, radius: d.radius, heroAlign: d.heroAlign },
  };
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function exportHtml(pkg: TemplatePackage) {
  const json = JSON.stringify(pkg, null, 2).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(pkg.name)} â€” AperÃ§u HAVEN</title>
<style>body{margin:0;font:16px Arial;color:#243047;background:#f4f6fb}.guide{padding:18px 5%;background:#fff;border-bottom:1px solid #ddd}.guide p{max-width:850px}.site{font-family:var(--font);color:var(--text);background:var(--bg);min-height:100vh}.nav{padding:22px 6%;display:flex;justify-content:space-between;align-items:center;background:var(--surface)}.nav b{font-size:26px}.nav span{color:var(--accent)}.hero{min-height:430px;display:grid;align-content:center;padding:5% 10%;text-align:var(--align);background:linear-gradient(125deg,var(--surface),var(--bg))}.hero h1{font-size:clamp(38px,6vw,76px);margin:0 0 16px}.hero p{font-size:22px;max-width:700px;margin:0 auto 30px}.hero.left p{margin-left:0}.button{background:var(--accent);color:white;padding:15px 25px;border-radius:var(--radius);display:inline-block}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:22px;padding:5% 8%}.card{padding:30px;background:var(--surface);border-radius:var(--radius)}textarea{width:100%;height:380px;box-sizing:border-box;font:13px monospace}details{padding:20px 5%;background:#fff}</style>
<div class="guide"><strong>HAVEN â€” aperÃ§u local du modÃ¨le ${escapeHtml(pkg.name)}</strong><p>Modifiez les valeurs JSON ci-dessous, puis cliquez sur Â« Appliquer Â». Enregistrez ensuite ce fichier HTML et importez-le dans HAVEN Admin. Cet aperÃ§u reprÃ©sente le design ; le catalogue et les formulaires rÃ©els restent gÃ©rÃ©s par HAVEN.</p></div>
<details><summary>Modifier le modÃ¨le</summary><textarea id="manifest">${escapeHtml(json)}</textarea><p><button id="apply">Appliquer le design</button> <button id="download">Enregistrer le fichier modifiÃ©</button></p><p id="error" role="alert"></p></details>
<div class="site" id="site"><div class="nav"><b>haven<span>.</span></b><span>Accueilã€€ Biensã€€ Servicesã€€ Contact</span></div><div class="hero"><h1>Un lieu, une histoire.</h1><p>DÃ©couvrez des biens sÃ©lectionnÃ©s pour votre prochain chapitre.</p><div><span class="button">Explorer les propriÃ©tÃ©s â†—</span></div></div><div class="cards"><div class="card"><h2>Maison dâ€™exception</h2><p>Un cadre de vie unique.</p></div><div class="card"><h2>Appartement lumineux</h2><p>Une adresse Ã  dÃ©couvrir.</p></div><div class="card"><h2>Notre expertise</h2><p>Un accompagnement sur mesure.</p></div></div></div>
<script>function apply(){try{const p=JSON.parse(document.getElementById('manifest').value),d=p.design,s=document.getElementById('site');for(const [k,v] of Object.entries({'--accent':d.accent,'--bg':d.background,'--text':d.foreground,'--surface':d.surface,'--font':d.font,'--radius':d.radius+'px','--align':d.heroAlign}))s.style.setProperty(k,v);s.querySelector('.hero').classList.toggle('left',d.heroAlign==='left');document.getElementById('error').textContent='';return true}catch(e){document.getElementById('error').textContent=e.message;return false}}document.getElementById('apply').onclick=apply;document.getElementById('download').onclick=()=>{if(!apply())return;const clone=document.documentElement.cloneNode(true);clone.querySelector('#manifest').textContent=document.getElementById('manifest').value;const html=clone.outerHTML;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['<!doctype html>'+html],{type:'text/html'}));a.download='haven-modele-'+JSON.parse(document.getElementById('manifest').value).id+'.html';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};apply();</script></html>`;
}

export function importHtml(html: string): TemplatePackage {
  const match = html.match(/<textarea id="manifest">([\s\S]*?)<\/textarea>/i);
  if (!match) throw new Error('Ce fichier ne contient pas de modÃ¨le HAVEN.');
  const decoded = match[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  return validatePackage(JSON.parse(decoded));
}
