import { getStudio, mediaURL, fonts, views, type Entry, type SiteConfig, type NavItem } from './demo';
import { sections } from './catalog';
import { paletteText } from './palette';
export { mediaURL } from './demo';

export const previewKey = (token: string) => 'haven-studio-preview:' + token;
export const heroCopy = {
  prestige: null,
  luxury: ['L’art de vivre autrement.', 'Découvrez une sélection de propriétés de caractère.'],
  modern: ['Trouvez votre futur chez-vous.', 'Acheter, louer ou investir.'],
  minimal: ['Un lieu, une histoire.', 'Des biens choisis avec soin.'],
  corporate: ['L’expertise au service de vos projets.', 'Vente, location et estimation.'],
};

export function resolvePresentation(tenant: string, token: string | null, authorized: boolean) {
  const preview = token && authorized
    ? readPreview(token, tenant)
    : undefined;
  return { preview: Boolean(preview), site: preview ?? getStudio(tenant).published };
}

function readPreview(token: string, tenant: string): SiteConfig | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(previewKey(token)) ?? 'null');
    return value?.tenant === tenant ? value.site : undefined;
  } catch { return undefined; }
}

export function studioSettings(tenant: string) { return getStudio(tenant).published?.settings ?? {}; }

function search(formAction: string, tenant: string) {
  const form = document.createElement('form');
  form.className = 'haven-hero-search';
  form.action = formAction;
  const url = new URL(formAction, location.href);
  for (const [name, value] of url.searchParams) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.append(input);
  }
  if (!url.searchParams.has('tenant')) {
    const input = document.createElement('input');
    input.type = 'hidden'; input.name = 'tenant'; input.value = tenant;
    form.append(input);
  }
  const input = document.createElement('input');
  input.name = 'q'; input.placeholder = 'Ville, adresse ou mot-clé'; input.setAttribute('aria-label', 'Ville, adresse ou mot-clé');
  const button = document.createElement('button');
  button.className = 'hw-btn gold'; button.textContent = 'Rechercher';
  form.append(input, button);
  return form;
}

export function applyPresentation(site: SiteConfig, context: { tenant: string; route: string; preview: boolean; live?: boolean; link: (view: string) => string }) {
  const root = document.querySelector<HTMLElement>('#app');
  const main = root?.querySelector('#hw-main');
  if (!root || !main) return;

  root.dataset.havenLayout = site.version.layout;
  const design = site.version.design;
  if (design) {
    root.style.setProperty('--hw-gold', design.accent);
    root.style.setProperty('--haven-background', design.background);
    root.style.setProperty('--haven-foreground', design.foreground);
    root.style.setProperty('--hw-cream', design.surface);
    root.style.setProperty('--haven-font', design.font);
    root.style.setProperty('--haven-radius', `${design.radius}px`);
    root.dataset.havenHeroAlign = design.heroAlign;
    if (design.customCss) {
      const style = document.createElement('style');
      style.textContent = design.customCss;
      document.head.append(style);
    }
  }
  for (const [key, color] of [['--hw-gold', site.accent === '#3568e8' ? '' : site.accent], ['--haven-background', site.background], ['--haven-foreground', site.foreground]]) {
    if (/^#[0-9a-f]{6}$/i.test(color)) root.style.setProperty(key, color);
    else if (!design) root.style.removeProperty(key);
  }
  if (/^#[0-9a-f]{6}$/i.test(site.primary) || /^#[0-9a-f]{6}$/i.test(site.secondary)) root.dataset.havenCustomPalette = 'true';
  for (const [key, color] of [['--haven-primary', site.primary], ['--haven-secondary', site.secondary]]) if (/^#[0-9a-f]{6}$/i.test(color)) root.style.setProperty(key, color);
  if (/^#[0-9a-f]{6}$/i.test(site.primary)) root.style.setProperty('--haven-primary-contrast', paletteText(site.primary));
  if (/^#[0-9a-f]{6}$/i.test(site.accent)) root.style.setProperty('--haven-accent-contrast', paletteText(site.accent));
  if (fonts.some(font => font === site.font)) root.style.setProperty('--haven-font', site.font);
  else if (!design) root.style.removeProperty('--haven-font');

  if (context.route === 'home') {
    if (!context.live) {
      const blocks = new Map(sections.map((key, index) => [key, main.children.item(index + 1)]));
      for (const [section, element] of blocks) element?.setAttribute('data-haven-section', section);
      for (const key of new Set([...site.version.order, ...sections])) {
        const block = blocks.get(key);
        if (block) main.append(block);
      }
    }
    const hero = main.querySelector('.hw-hero');
    const copy = heroCopy[site.version.layout];
    if (hero && site.tagline) {
      const heading = hero.querySelector('.hw-hero-content h1');
      if (heading) heading.textContent = site.tagline;
    }
    if (hero && copy) {
      const heading = hero.querySelector('.hw-hero-content h1');
      const description = hero.querySelector('.hw-hero-content p');
      if (heading?.textContent === 'L’immobilier à la hauteur de vos aspirations.') heading.textContent = copy[0];
      if (description) description.textContent = copy[1];
    }
    if (hero && site.version.layout === 'modern' && !hero.querySelector('.haven-hero-search')) hero.querySelector('.hw-hero-content')?.append(search(context.link('properties'), context.tenant));
    const image = mediaURL(site.heroImage || design?.heroPosterUrl || '');
    const video = mediaURL(site.heroVideo || design?.heroVideoUrl || '');
    const media = hero?.querySelector<HTMLVideoElement>('video');
    if (hero && media && (image || video)) {
      if (video) {
        media.src = video;
        if (image) media.poster = image;
      } else {
        const replacement = document.createElement('img');
        replacement.className = 'haven-hero-image'; replacement.alt = ''; replacement.src = image;
        media.replaceWith(replacement);
        hero.querySelector('.hw-video-control')?.remove();
      }
      hero.querySelector('.hw-hero-caption')?.remove();
    } else if (hero && image && !video) {
      const existing = hero.querySelector<HTMLImageElement>('.haven-hero-image');
      if (existing) existing.src = image;
    }
  }

  const pageCopy = design?.pages?.[context.route];
  if (!context.live && pageCopy && (pageCopy.title || pageCopy.intro)) {
    const section = document.createElement('section');
    section.className = 'hw-section hw-wrap';
    const title = document.createElement('h1'); title.textContent = pageCopy.title;
    const intro = document.createElement('p'); intro.textContent = pageCopy.intro;
    section.append(title, intro);
    main.prepend(section);
  }

  if (site.navigation.length) {
    const nav = root.querySelector('.hw-nav');
    if (nav) {
      const createLink = (item: NavItem) => {
        const a = document.createElement('a');
        a.href = context.link(item.view) + (item.href && /^(transaction=(Vente|Location)|layout=list)$/.test(item.href) ? '&' + item.href : ''); a.textContent = item.label;
        if (item.view === context.route) a.setAttribute('aria-current', 'page');
        return a;
      };
      nav.replaceChildren(...site.navigation.filter(item => views.includes(item.view)).map(item => {
        if (!item.children?.length) return createLink(item);
        const group = document.createElement('details');
        const summary = document.createElement('summary'); summary.textContent = item.label;
        const inner = document.createElement('div');
        inner.replaceChildren(...item.children.filter(child => views.includes(child.view)).map(createLink));
        group.append(summary, inner);
        return group;
      }));
    }
  }

  const entries = applyEditorialContent(root, site.content, context.route, context.preview && Boolean((site as SiteConfig & { inlineEdit?: boolean }).inlineEdit));
  if (context.preview) {
    parent.postMessage({ type: 'haven-content', route: context.route, entries }, location.origin);
    for (const form of root.querySelectorAll<HTMLFormElement>('form[data-kind]')) form.addEventListener('submit', event => event.stopImmediatePropagation(), true);
  }
}

export function applyEditorialContent(root: HTMLElement, content: Record<string, string>, route: string, inlineEdit = false) {
  const entries: Entry[] = [];
  const counter = new Map<string, number>();
  const sectionName = (element: Element) => {
    if (element.closest('header')) return 'header';
    if (element.closest('footer, .hw-newsletter, .hw-cta')) return 'footer';
    const section = element.closest('[data-haven-section]')?.getAttribute('data-haven-section');
    return section ? route + '/' + section : route;
  };
  const declare = (kind: Entry['kind'], value: string, scope: string, label = value) => {
    const fingerprint = scope + ':' + kind + ':' + value;
    const index = counter.get(fingerprint) ?? 0;
    counter.set(fingerprint, index + 1);
    const key = fingerprint + ':' + index;
    entries.push({ key, kind, value, label });
    return Object.hasOwn(content, key) ? content[key] : undefined;
  };
  const omit = '.hw-hero-content h1, .hw-brand, .hw-nav, .hw-property, .hw-gallery, .hw-detail, .hw-facts, #hw-results, .hw-neighborhood-grid, .hw-demo-bar, .haven-hero-search';
  const inlineNodes: { node: Node; key: string }[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    const value = node.textContent?.trim();
    if (!value || !parent || parent.closest(omit + ', svg, script, style') || !/[\p{L}]/u.test(value)) continue;
    const key = 'home:hero:subtitle';
    const isHeroSubtitle = parent.matches('.hw-hero-content p');
    if (isHeroSubtitle) entries.push({ key, kind: 'text', value, label: 'Sous-titre du hero' });
    const replacement = isHeroSubtitle ? content[key] : declare('text', value, sectionName(parent));
    if (replacement !== undefined) node.textContent = node.textContent!.replace(value, () => replacement);
    if (inlineEdit && !parent.closest('a,button,summary,label')) inlineNodes.push({ node, key: isHeroSubtitle ? key : entries[entries.length - 1].key });
  }
  const identity = root.dataset.siteTitle;
  const brandName = identity && content['home:text:' + identity + ':0'];
  if (brandName) {
    for (const label of root.querySelectorAll('.hw-brand span > small')) {
      const name = label.previousSibling;
      if (name?.nodeType === Node.TEXT_NODE) name.textContent = brandName;
    }
  }
  for (const { node, key } of inlineNodes) {
    if (!node.parentNode) continue;
    const span = document.createElement('span');
    span.textContent = node.textContent;
    span.contentEditable = 'plaintext-only';
    span.setAttribute('role', 'textbox');
    span.setAttribute('aria-label', 'Modifier ce texte');
    span.className = 'haven-inline-text';
    span.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); span.blur(); } });
    span.addEventListener('blur', () => { const next = span.textContent?.trim() ?? ''; if (next !== node.textContent?.trim()) parent.postMessage({ type: 'haven-inline-edit', key, value: next }, location.origin); });
    node.parentNode.replaceChild(span, node);
  }
  for (const image of root.querySelectorAll<HTMLImageElement>('img')) {
    if (image.closest(omit + ', .hw-hero, .hw-demo-photo')) continue;
    const replacement = declare('image', image.getAttribute('src') ?? '', sectionName(image), image.alt || 'Image éditoriale');
    const url = mediaURL(replacement ?? '');
    if (url) { image.hidden = false; image.src = url; }
  }
  return entries;
}
