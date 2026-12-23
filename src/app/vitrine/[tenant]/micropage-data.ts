import { createClient } from '../../../lib/supabase/server';
import { createAdminClient } from '../../../lib/supabase/admin';
import { localeFrom, type AgentLocale } from '../../../lib/ui/format';
import { mergeWebsite } from '../../website/constants';
import {
  isMicropageLayout, sanitizeMicropage, starterMicropage,
  type MicropageContent, type MicropageLayout, type MicropageListing,
} from '../../../core/micropage';

export type Search = Record<string, string | string[] | undefined>;
export const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';

export type Micropage = {
  tenant: string;
  layout: MicropageLayout;
  content: MicropageContent;
  listings: MicropageListing[];
  locale: AgentLocale;
  contact: boolean;
  visits: boolean;
  sellers: boolean;
  preview: boolean;
  /** Query string that keeps the preview on while navigating. */
  previewQuery: Record<string, string>;
};

/** A signed-in member of the tenant can open the saved draft; RLS decides. */
async function loadDraft(tenant: string, wanted: string): Promise<{ layout: MicropageLayout; content: MicropageContent } | null> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data: row } = await supabase.from('tenants').select('name, website').eq('id', tenant).maybeSingle();
  if (!row) return null;
  const { data: page } = await supabase.from('micropages').select('draft').eq('tenant_id', tenant).maybeSingle();
  const draft = page?.draft as Record<string, unknown> | undefined;
  const content = draft && Object.keys(draft).length
    ? sanitizeMicropage(draft, tenant)
    : starterMicropage(mergeWebsite(row.website), row.name as string, tenant);
  let layout: unknown = wanted;
  if (!isMicropageLayout(layout) && content.templateId) {
    const { data: version } = await supabase.from('template_versions').select('renderer').eq('template_id', content.templateId)
      .eq('status', 'published').order('version', { ascending: false }).limit(1).maybeSingle();
    layout = version?.renderer;
  }
  return { layout: isMicropageLayout(layout) ? layout : 'essentiel', content };
}

/** The micropage to show for this address, or null when the full website is online. */
export async function loadMicropage(tenant: string, sp: Search): Promise<Micropage | null> {
  const supabase = await createClient();
  // The Studio always previews the full website, even while the micropage is online.
  if (one(sp.studio) || one(sp.apercu) === 'site') {
    const { data: member } = await supabase.rpc('haven_access', { target: tenant });
    if (member === true) return null;
  }
  const wanted = one(sp.modele);
  const draft = one(sp.apercu) === 'micropage' ? await loadDraft(tenant, wanted) : null;
  let page = draft;
  if (!page) {
    const { data } = await supabase.rpc('haven_public_micropage', { target: tenant });
    const published = data as { renderer?: unknown; content?: unknown } | null;
    if (!published || !isMicropageLayout(published.renderer)) return null;
    page = { layout: published.renderer, content: sanitizeMicropage(published.content, tenant) };
  }
  const [listings, locale, meta] = await Promise.all([
    supabase.rpc('haven_public_micropage_listings', { target: tenant }),
    supabase.rpc('haven_public_locale', { target: tenant }),
    supabase.rpc('haven_public_site_meta', { target: tenant }),
  ]);
  const place = locale.data as { currency?: string; country?: string } | null;
  const options = meta.data as { contact?: boolean; visits?: boolean; sellers?: boolean } | null;
  const contact = options?.contact ?? true;
  return {
    tenant,
    layout: page.layout,
    content: page.content,
    listings: (listings.data ?? []) as MicropageListing[],
    locale: localeFrom(place?.currency, place?.country),
    contact,
    // haven_public_contact refuses every form once "Formulaire de contact" is off.
    visits: contact && (options?.visits ?? true),
    sellers: options?.sellers ?? true,
    preview: Boolean(draft),
    previewQuery: draft ? { apercu: 'micropage', ...(isMicropageLayout(wanted) ? { modele: wanted } : {}) } : {},
  };
}

export async function signMedia(paths: string[]): Promise<Map<string, string>> {
  const wanted = [...new Set(paths.filter(Boolean))];
  if (!wanted.length) return new Map();
  const { data } = await createAdminClient().storage.from('haven-media').createSignedUrls(wanted, 3600);
  return new Map((data ?? []).flatMap((item) => (item.signedUrl && item.path ? [[item.path, item.signedUrl] as const] : [])));
}
