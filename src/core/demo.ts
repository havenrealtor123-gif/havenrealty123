import { defaults, type Model, type Version, type Plan } from './catalog';

export const catalogKey = 'haven-website-catalog-v1';
export const fonts = ['Georgia', 'Arial', 'Trebuchet MS', 'Times New Roman', 'Verdana'] as const;
export const views = ['home', 'properties', 'featured', 'about', 'services', 'neighborhoods', 'projects', 'testimonials', 'blog', 'faq', 'contact', 'favorites', 'privacy'] as const;
export type View = typeof views[number];
export const editorialViews = [...views, 'article:0', 'article:1', 'article:2'] as const;
export type EditorialView = typeof editorialViews[number];
export type NavItem = { view: View; label: string; href?: string; children?: NavItem[] };
export const defaultNavigation: NavItem[] = [
  { view: 'home', label: 'Accueil' },
  { view: 'properties', label: 'Propriétés', children: [
    { view: 'properties', label: 'Toutes les propriétés' },
    { view: 'properties', label: 'Acheter', href: 'transaction=Vente' },
    { view: 'properties', label: 'Louer', href: 'transaction=Location' },
    { view: 'properties', label: 'Vue liste', href: 'layout=list' },
    { view: 'featured', label: 'Biens en vedette' },
  ] },
  { view: 'services', label: 'Services' },
  { view: 'about', label: 'À propos' },
  { view: 'neighborhoods', label: 'Découvrir', children: [
    { view: 'neighborhoods', label: 'Quartiers' },
    { view: 'testimonials', label: 'Témoignages' },
    { view: 'blog', label: 'Blog' },
    { view: 'faq', label: 'FAQ' },
  ] },
  { view: 'contact', label: 'Contact' },
];
export interface SiteConfig {
  model: string;
  version: Version;
  title: string;
  tagline: string;
  bio: string;
  logo: string;
  agentPhoto: string;
  accent: string;
  primary: string;
  secondary: string;
  background: string;
  foreground: string;
  font: string;
  heroImage: string;
  heroVideo: string;
  sections: string[];
  seoTitle: string;
  seoDescription: string;
  navigation: NavItem[];
  content: Record<string, string>;
  settings: Partial<Record<'enabled' | 'contact' | 'visits' | 'sellers' | 'autoTask' | 'showPhone' | 'showEmail', boolean>>;
}
export interface Revision { id: string; date: string; site: SiteConfig }
export interface Studio { draft?: SiteConfig; published?: SiteConfig; history: Revision[] }
export interface Entry { key: string; kind: 'text' | 'image' | 'video'; value: string; current?: string; label: string; section?: string }
export interface AgentContext {
  tenant: string;
  plan: Plan;
  website: Record<string, unknown>;
  profile: Record<string, unknown>;
}
export interface AdminContext {
  tenants: { id: string; company: string }[];
  audit: (action: string, target: string) => void;
}

export function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback; }
  catch { return fallback; }
}

export const studioKey = (tenant: string) => 'haven-website-studio-v1:' + tenant;
export const getStudio = (tenant: string) => read<Studio>(studioKey(tenant), { history: [] });
export const getCatalog = () => read<Model[]>(catalogKey, defaults);

export function createDraft(ctx: AgentContext): SiteConfig {
  const source = (key: string) => String(ctx.website[key] ?? '');
  const initialModel = defaults.find((item) => item.id === source('templateId')) ?? defaults.find((item) => item.id === source('layout')) ?? defaults[0];
  return {
    model: initialModel.id, version: initialModel.versions[0], title: source('title'), tagline: source('tagline'),
    bio: source('bio'), logo: source('logo') || String(ctx.profile.logo ?? ''), accent: source('accent'), primary: source('primary'), secondary: source('secondary'), background: source('background'), foreground: source('foreground'),
    font: source('font'), agentPhoto: source('agentPhoto'), heroImage: source('heroImage'), heroVideo: source('heroVideo'), sections: Array.isArray(ctx.website.sections) ? ctx.website.sections.filter((value): value is string => typeof value === 'string') : [], seoTitle: source('seoTitle'), seoDescription: source('seoDescription'),
    content: {}, navigation: structuredClone(defaultNavigation), settings: {},
  };
}

export function mediaURL(value: string) {
  if (!value) return '';
  if (/^data:(image\/(png|jpeg|webp|gif|avif)|video\/(mp4|webm));base64,[a-z0-9+/=]+$/i.test(value)) return value;
  if (/^\/?assets\/website\/[\w.-]+$/.test(value)) return '/' + value.replace(/^\//, '');
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export function previewURL(tenant: string, token: string, view = 'home') {
  const [route, post] = view.split(':');
  return '/studio-preview?' + new URLSearchParams({ tenant, studio: token, view: route, ...(post === undefined ? {} : { post }) });
}
