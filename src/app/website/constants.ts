// Shared, non-server constants and helpers for the "Mon site web" screens.
// Kept out of actions.ts because a 'use server' file may only export async
// functions. These mirror the prototype's website/domain simulation.

export const HAVEN_SUFFIX = 'haven.example';

// The website renderers available to the public storefront. Mirrors the
// template_versions.renderer check constraint in the database.
export const LAYOUTS = ['prestige', 'luxury', 'modern', 'minimal', 'corporate'] as const;
export type Layout = (typeof LAYOUTS)[number];
export const DEFAULT_LAYOUT: Layout = 'prestige';
export const isLayout = (value: unknown): value is Layout =>
  typeof value === 'string' && (LAYOUTS as readonly string[]).includes(value);

export const RESERVED_SLUGS = new Set([
  'www', 'admin', 'api', 'app', 'crm', 'mail', 'support', 'login', 'assets',
  'static', 'status', 'help', 'dashboard', 'haven', 'ftp', 'blog', 'cdn',
]);

export type DomainStatus = 'pending' | 'verified' | 'disconnected';

export type Domain = {
  id: string;
  name: string;
  status: DomainStatus;
  createdAt: string;
  verifiedAt: string | null;
};

export type WebsiteConfig = {
  title: string;
  tagline: string;
  bio: string;
  accent: string;
  seoTitle: string;
  seoDescription: string;
  layout: Layout; // chosen storefront renderer (website model)
  templateId: string; // id of the admin template behind that renderer
  enabled: boolean;
  contact: boolean;
  visits: boolean;
  sellers: boolean;
  autoTask: boolean;
  showPhone: boolean;
  showEmail: boolean;
  publicPhone: string;
  slug: string;
  primaryDomainId: string; // 'haven' or a domain id
  domains: Domain[];
};

export const DEFAULT_WEBSITE: WebsiteConfig = {
  title: '',
  tagline: 'Votre projet immobilier commence ici.',
  bio: '',
  accent: '#3568e8',
  seoTitle: '',
  seoDescription: '',
  layout: DEFAULT_LAYOUT,
  templateId: DEFAULT_LAYOUT,
  enabled: true,
  contact: true,
  visits: true,
  sellers: true,
  autoTask: true,
  showPhone: true,
  showEmail: true,
  publicPhone: '',
  slug: '',
  primaryDomainId: 'haven',
  domains: [],
};

/** A URL-safe slug from an arbitrary name (accent-stripped, lowercased). */
export function slugify(value: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);

/** Merge a raw JSON object from the DB onto the defaults, keeping valid fields. */
export function mergeWebsite(raw: unknown): WebsiteConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const domains = Array.isArray(r.domains)
    ? (r.domains as unknown[])
        .filter((d): d is Record<string, unknown> => !!d && typeof d === 'object')
        .map((d) => ({
          id: str(d.id) || uid(),
          name: str(d.name),
          status: (['pending', 'verified', 'disconnected'].includes(str(d.status))
            ? str(d.status)
            : 'pending') as DomainStatus,
          createdAt: str(d.createdAt) || new Date().toISOString(),
          verifiedAt: typeof d.verifiedAt === 'string' ? d.verifiedAt : null,
        }))
        .filter((d) => d.name)
    : [];

  return {
    title: str(r.title, DEFAULT_WEBSITE.title),
    tagline: str(r.tagline, DEFAULT_WEBSITE.tagline),
    bio: str(r.bio, DEFAULT_WEBSITE.bio),
    accent: str(r.accent, DEFAULT_WEBSITE.accent),
    seoTitle: str(r.seoTitle, DEFAULT_WEBSITE.seoTitle),
    seoDescription: str(r.seoDescription, DEFAULT_WEBSITE.seoDescription),
    layout: isLayout(r.layout) ? r.layout : DEFAULT_WEBSITE.layout,
    templateId: str(r.templateId, DEFAULT_WEBSITE.templateId),
    enabled: bool(r.enabled, DEFAULT_WEBSITE.enabled),
    contact: bool(r.contact, DEFAULT_WEBSITE.contact),
    visits: bool(r.visits, DEFAULT_WEBSITE.visits),
    sellers: bool(r.sellers, DEFAULT_WEBSITE.sellers),
    autoTask: bool(r.autoTask, DEFAULT_WEBSITE.autoTask),
    showPhone: bool(r.showPhone, DEFAULT_WEBSITE.showPhone),
    showEmail: bool(r.showEmail, DEFAULT_WEBSITE.showEmail),
    publicPhone: str(r.publicPhone, DEFAULT_WEBSITE.publicPhone),
    slug: str(r.slug, DEFAULT_WEBSITE.slug),
    primaryDomainId: str(r.primaryDomainId, DEFAULT_WEBSITE.primaryDomainId),
    domains,
  };
}

export function uid(prefix = 'domain'): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36)}`;
}

/** Effective slug: stored one, else derived from the company name. */
export function effectiveSlug(config: WebsiteConfig, company: string): string {
  return config.slug || slugify(company) || 'mon-agence';
}

export function subdomainAddress(config: WebsiteConfig, company: string): string {
  return `${effectiveSlug(config, company)}.${HAVEN_SUFFIX}`;
}

export function domainById(config: WebsiteConfig, id: string): Domain | undefined {
  return config.domains.find((d) => d.id === id);
}

/** The primary public address (a verified custom domain, else the sub-domain). */
export function primaryDomain(config: WebsiteConfig, company: string): string {
  if (config.primaryDomainId !== 'haven') {
    const d = domainById(config, config.primaryDomainId);
    if (d && d.status === 'verified') return d.name;
  }
  return subdomainAddress(config, company);
}

/**
 * Validate a candidate sub-domain slug against the current one.
 * Returns '' when acceptable, else a human message. Mirrors the prototype.
 */
export function slugIssue(raw: string, currentSlug: string): string {
  const slug = String(raw || '').trim().toLowerCase();
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length < 3 || slug.length > 60) {
    return 'Utilisez 3 à 60 caractères : lettres minuscules, chiffres et tirets simples, sans tiret aux extrémités.';
  }
  if (slug === currentSlug) return '';
  if (RESERVED_SLUGS.has(slug)) return 'Cet identifiant est réservé par Haven.';
  return '';
}

export function normalizedDomain(value: string): string {
  return String(value || '').trim().toLowerCase().replace(/\.$/, '');
}

export function validDomain(name: string): boolean {
  return (
    name.length <= 253 &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/.test(name)
  );
}

/** Simulated DNS records for a custom domain (fictitious values). */
export function dnsRecords(domain: Domain): string[][] {
  const parts = domain.name.split('.');
  const apex = parts.length === 2;
  return [
    [apex ? 'A' : 'CNAME', apex ? '@' : domain.name, apex ? '192.0.2.10' : 'cname.haven.example'],
    ['TXT', `_haven-verify.${domain.name}`, `haven-demo-${domain.id}`],
  ];
}

export const PLAN_FEATURES: [string, boolean, boolean][] = [
  ['CRM et site immobilier', true, true],
  ['Sous-domaine personnalisable', true, true],
  ['Domaine personnel', false, true],
  ['HTTPS à terme', true, true],
  ['Marque blanche à terme', false, true],
  ['Personnalisation avancée à terme', false, true],
];
