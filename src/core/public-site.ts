import { getStudio, mediaURL, fonts, views, type Entry, type SiteConfig, type NavItem } from './demo';
import { sections } from './catalog';
import { paletteText } from './palette';
import { resolveHeroMedia } from './hero-media';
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

  const brand = root.querySelector<HTMLElement>('.hw-brand');
  if (brand) {
    const title = brand.querySelector<HTMLElement>(':scope > span:last-child');
    const titleNode = title?.firstChild;
    if (titleNode?.nodeType === Node.TEXT_NODE && site.title) titleNode.textContent = site.title;
    const logo = mediaURL(site.logo);
    const currentLogo = brand.querySelector<HTMLImageElement>(':scope > img');
    if (logo) {
      if (currentLogo) currentLogo.src = logo;
      else if (title) {
        const image = document.createElement('img');
        image.alt = '';
        image.src = logo;
        brand.insertBefore(image, title);
        brand.querySelector(':scope > span:first-child')?.remove();
      }
    }
  }

  const agentPhoto = mediaURL(site.agentPhoto || '');
  if (agentPhoto) {
    root.querySelectorAll<HTMLElement>('.hw-agent-frame').forEach((frame) => {
      const current = frame.querySelector<HTMLImageElement>('.hw-agent-photo');
      if (current) current.src = agentPhoto;
      else {
        const image = document.createElement('img');
        image.className = 'hw-agent-photo';
        image.alt = '';
        image.src = agentPhoto;
        frame.replaceChildren(image);
      }
    });
    root.querySelectorAll<HTMLImageElement>('.hw-detail-agent img[data-agent-photo]').forEach((image) => { image.src = agentPhoto; });
  }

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
    const { image, video } = resolveHeroMedia(
      { heroImage: mediaURL(site.heroImage), heroVideo: mediaURL(site.heroVideo) },
      { heroPosterUrl: mediaURL(design?.heroPosterUrl || ''), heroVideoUrl: mediaURL(design?.heroVideoUrl || '') },
    );
    if (hero && (image || video)) {
      const current = hero.querySelector<HTMLVideoElement | HTMLImageElement>('video, .haven-hero-image');
      if (video) {
        const media = current instanceof HTMLVideoElement ? current : document.createElement('video');
        media.autoplay = true; media.muted = true; media.loop = true; media.playsInline = true;
        media.src = video;
        media.poster = image;
        if (media !== current) {
          if (current) current.replaceWith(media);
          else hero.prepend(media);
        }
      } else {
        const replacement = current instanceof HTMLImageElement ? current : document.createElement('img');
        replacement.className = 'haven-hero-image'; replacement.alt = ''; replacement.src = image;
        if (replacement !== current) {
          if (current) current.replaceWith(replacement);
          else hero.prepend(replacement);
        }
        hero.querySelector('.hw-video-control')?.remove();
      }
      hero.querySelector('.hw-hero-caption')?.remove();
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

  const entries = applyEditorialContent(root, site.content, context.route, context.preview && Boolean((site as SiteConfig & { inlineEdit?: boolean }).inlineEdit), context.preview);
  if (context.preview) {
    parent.postMessage({ type: 'haven-content', route: context.route, entries }, location.origin);
    for (const form of root.querySelectorAll<HTMLFormElement>('form[data-kind]')) form.addEventListener('submit', event => event.stopImmediatePropagation(), true);
  }
}

export function applyEditorialContent(root: HTMLElement, content: Record<string, string>, route: string, inlineEdit = false, preview = false, sourcesOf: (text: string) => string[] = () => []) {
  const entries: Entry[] = [];
  const counter = new Map<string, number>();
  const legacyCounter = new Map<string, number>();
  const sectionName = (element: Element) => {
    if (element.closest('header')) return 'header';
    if (element.closest('footer, .hw-newsletter, .hw-cta')) return 'footer';
    const section = element.closest('[data-haven-section]')?.getAttribute('data-haven-section');
    return section ? route + '/' + section : route;
  };
  const sectionLabel = (element: Element, scope: string) => {
    if (element.closest('header')) return 'En-tête';
    if (element.closest('footer, .hw-newsletter, .hw-cta')) return 'Pied de page';
    const block = element.closest('section');
    const heading = block?.querySelector('h1, h2')?.textContent?.trim();
    if (heading) return heading;
    const section = scope.split('/')[1];
    return ({ services: 'Services', about: 'À propos', listings: 'Propriétés', areas: 'Quartiers', reviews: 'Témoignages', journal: 'Journal', figures: 'Chiffres clés', process: 'Processus', benefits: 'Avantages' } as Record<string, string>)[section] ?? 'Accueil';
  };
  const fieldLabel = (element: Element, value: string, scope: string) => {
    const section = sectionLabel(element, scope);
    if (element.matches('.hw-hero-agent')) return 'Nom affiché dans le hero';
    const service = element.closest('.hw-service');
    if (service) {
      const serviceTitle = service.querySelector('h3')?.textContent?.trim();
      return element.matches('h3') ? `Titre du service${serviceTitle ? ` « ${serviceTitle} »` : ''}` : `Description du service${serviceTitle ? ` « ${serviceTitle} »` : ''}`;
    }
    if (element.matches('h1, h2, h3')) return `Titre de section — ${section}`;
    if (element.matches('p')) return `Description — ${section}`;
    return `Texte — ${section}`;
  };
  const declare = (kind: Entry['kind'], value: string, scope: string, element: Element, label = fieldLabel(element, value, scope)) => {
    const fingerprint = scope + ':' + kind + ':' + value;
    const stableScope = scope + ':' + kind;
    const stableIndex = counter.get(stableScope) ?? 0;
    counter.set(stableScope, stableIndex + 1);
    const legacyIndex = legacyCounter.get(fingerprint) ?? 0;
    legacyCounter.set(fingerprint, legacyIndex + 1);
    // Keep a semantic key independent from the theme's default wording. Older
    // publications used the full source text in the key, so fall back to that
    // format to preserve existing customizations after a model switch.
    const key = stableScope + ':' + stableIndex;
    const legacyKey = fingerprint + ':' + legacyIndex;
    const replacement = Object.hasOwn(content, key)
      ? content[key]
      : Object.hasOwn(content, legacyKey)
        ? content[legacyKey]
        // On a translated page the key may hold the French default instead.
        : sourcesOf(value).map((source) => content[scope + ':' + kind + ':' + source + ':' + legacyIndex]).find((text) => text !== undefined);
    entries.push({ key, kind, value, current: replacement ?? value, label, section: sectionLabel(element, scope) });
    return replacement !== undefined && sourcesOf(value).includes(replacement.trim()) ? undefined : replacement;
  };
  const omit = '.hw-hero-content h1, .hw-hero-agent, .hw-brand, .hw-nav, .hw-property, .hw-gallery, .hw-detail, .hw-facts, #hw-results, .hw-neighborhood-grid, .hw-demo-bar, .haven-hero-search, a[href^="mailto:"], a[href^="tel:"]';
  const inlineNodes: { node: Node; key: string }[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    const value = node.textContent?.trim();
    if (!value || !parent || parent.closest(omit + ', svg, script, style') || !/[\p{L}]/u.test(value)) continue;
    const key = 'home:hero:subtitle';
    const isHeroSubtitle = parent.matches('.hw-hero-content p');
    if (isHeroSubtitle) {
      entries.push({ key, kind: 'text', value, current: content[key] ?? value, label: 'Sous-titre du hero', section: 'Accueil' });
      parent.dataset.havenEntryKey = key;
    }
    const replacement = isHeroSubtitle ? (sourcesOf(value).includes(content[key]) ? undefined : content[key]) : declare('text', value, sectionName(parent), parent);
    if (!isHeroSubtitle) parent.dataset.havenEntryKey = entries[entries.length - 1].key;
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
    const replacement = declare('image', image.getAttribute('src') ?? '', sectionName(image), image, image.alt || 'Image éditoriale');
    image.dataset.havenEntryKey = entries[entries.length - 1].key;
    const url = mediaURL(replacement ?? '');
    if (url) { image.hidden = false; image.src = url; }
  }
  // Published copy must never enable Studio's click interception.
  root.dataset.havenSelectionEnabled = String(preview);
  if (preview && root.dataset.havenSelectionReady !== 'true') {
    root.addEventListener('click', event => {
      if (root.dataset.havenSelectionEnabled !== 'true') return;
      const target = (event.target as Element | null)?.closest<HTMLElement>('[data-haven-entry-key]');
      const key = target?.dataset.havenEntryKey;
      if (!key) return;
      event.preventDefault();
      parent.postMessage({ type: 'haven-preview-select-entry', key, route }, location.origin);
    });
    window.addEventListener('message', event => {
      if (root.dataset.havenSelectionEnabled !== 'true') return;
      if (event.origin !== location.origin || event.source !== window.parent || event.data?.type !== 'haven-select-entry' || typeof event.data.key !== 'string') return;
      root.querySelectorAll('.haven-preview-selected').forEach(node => node.classList.remove('haven-preview-selected'));
      const target = [...root.querySelectorAll<HTMLElement>('[data-haven-entry-key]')].find(node => node.dataset.havenEntryKey === event.data.key);
      if (!target) return;
      target.classList.add('haven-preview-selected');
      target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    });
    root.dataset.havenSelectionReady = 'true';
  }
  return entries;
}
