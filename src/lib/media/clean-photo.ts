import sharp from 'sharp';
import type { createAdminClient } from '../supabase/admin';

const FORMATS = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' } as const;
const BUCKET = 'haven-media';

/**
 * Phone photos often carry the GPS position in their metadata. Returns the image
 * without it (orientation applied first), or the same bytes when there is none.
 */
export async function cleanPhoto(bytes: Uint8Array, mime: string): Promise<Uint8Array> {
  const format = FORMATS[mime as keyof typeof FORMATS];
  if (!format) throw new Error('Format non pris en charge.');
  const meta = await sharp(bytes).metadata();
  if (!meta.exif && !meta.xmp && !meta.iptc) return bytes;
  const image = sharp(bytes).rotate().keepIccProfile();
  return new Uint8Array(await image.toFormat(format, format === 'png' ? {} : { quality: format === 'avif' ? 65 : 90 }).toBuffer());
}

/** Clean photos uploaded before this rule existed. Returns false if one could not be. */
export async function cleanListingPhotos(admin: ReturnType<typeof createAdminClient>, tenant: string, listing: string): Promise<boolean> {
  const folder = `${tenant}/properties/${listing}`;
  const storage = admin.storage.from(BUCKET);
  const { data: files, error } = await storage.list(folder, { limit: 100 });
  if (error) return false;
  let ok = true;
  for (const file of (files ?? []).filter((item) => item.id !== null)) {
    try {
      const { data } = await storage.download(`${folder}/${file.name}`);
      if (!data) throw new Error('download');
      const mime = (file.metadata as { mimetype?: string } | null)?.mimetype || data.type;
      const before = new Uint8Array(await data.arrayBuffer());
      const after = await cleanPhoto(before, mime);
      if (after === before) continue;
      const saved = await storage.upload(`${folder}/${file.name}`, after, { contentType: mime, upsert: true });
      if (saved.error) throw saved.error;
    } catch { ok = false; }
  }
  return ok;
}
