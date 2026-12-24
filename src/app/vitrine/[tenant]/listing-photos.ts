import type { createAdminClient } from '../../../lib/supabase/admin';
import { isMlsId, type MlsData } from '../../../lib/mls/convert';

// Listing photos, signed for visitors. Shared by the website models and the micropages.
const BUCKET = 'haven-media';

/** MLS photos stay on the MLS servers: their addresses come with the synchronised listing. */
async function mlsPhotos(admin: ReturnType<typeof createAdminClient>, tenant: string, ids: string[]): Promise<Map<string, MlsData['photos']>> {
  const wanted = ids.filter(isMlsId);
  if (!wanted.length) return new Map();
  const { data } = await admin.from('properties').select('id, mls_data').eq('tenant_id', tenant).in('id', wanted);
  return new Map(((data ?? []) as { id: string; mls_data: Partial<MlsData> | null }[]).map((row) => [row.id, row.mls_data?.photos ?? []]));
}

export async function listThumbs(
  admin: ReturnType<typeof createAdminClient>,
  tenant: string,
  ids: string[],
): Promise<Map<string, string>> {
  const thumb = new Map<string, string>();
  if (ids.length === 0) return thumb;
  for (const [id, photos] of await mlsPhotos(admin, tenant, ids)) if (photos[0]) thumb.set(id, photos[0].thumb || photos[0].url);
  const found = await Promise.all(
    ids.filter((id) => !isMlsId(id)).map(async (id) => {
      const { data: files } = await admin.storage
        .from(BUCKET)
        .list(`${tenant}/properties/${id}`, { limit: 1, sortBy: { column: 'name', order: 'asc' } });
      const file = (files ?? []).find((f) => f.id !== null);
      return file ? { id, path: `${tenant}/properties/${id}/${file.name}` } : null;
    }),
  );
  const paths = found.filter((x): x is { id: string; path: string } => x !== null);
  if (paths.length === 0) return thumb;
  const { data: signed } = await admin.storage.from(BUCKET).createSignedUrls(
    paths.map((x) => x.path),
    3600,
  );
  (signed ?? []).forEach((s, i) => {
    if (s.signedUrl) thumb.set(paths[i].id, s.signedUrl);
  });
  return thumb;
}

export async function listPhotos(admin: ReturnType<typeof createAdminClient>, tenant: string, id: string): Promise<string[]> {
  if (isMlsId(id)) return ((await mlsPhotos(admin, tenant, [id])).get(id) ?? []).map((photo) => photo.url);
  const { data: files } = await admin.storage
    .from(BUCKET)
    .list(`${tenant}/properties/${id}`, { limit: 20, sortBy: { column: 'name', order: 'asc' } });
  const paths = (files ?? []).filter((f) => f.id !== null).map((f) => `${tenant}/properties/${id}/${f.name}`);
  if (paths.length === 0) return [];
  const { data: signed } = await admin.storage.from(BUCKET).createSignedUrls(paths, 3600);
  return (signed ?? []).map((s) => s.signedUrl).filter((u): u is string => Boolean(u));
}
