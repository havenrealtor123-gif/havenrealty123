import type { createAdminClient } from '../../../lib/supabase/admin';

// Listing photos, signed for visitors. Shared by the website models and the micropages.
const BUCKET = 'haven-media';

export async function listThumbs(
  admin: ReturnType<typeof createAdminClient>,
  tenant: string,
  ids: string[],
): Promise<Map<string, string>> {
  const thumb = new Map<string, string>();
  if (ids.length === 0) return thumb;
  const found = await Promise.all(
    ids.map(async (id) => {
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
  const { data: files } = await admin.storage
    .from(BUCKET)
    .list(`${tenant}/properties/${id}`, { limit: 20, sortBy: { column: 'name', order: 'asc' } });
  const paths = (files ?? []).filter((f) => f.id !== null).map((f) => `${tenant}/properties/${id}/${f.name}`);
  if (paths.length === 0) return [];
  const { data: signed } = await admin.storage.from(BUCKET).createSignedUrls(paths, 3600);
  return (signed ?? []).map((s) => s.signedUrl).filter((u): u is string => Boolean(u));
}
