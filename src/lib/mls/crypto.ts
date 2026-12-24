import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { MlsError } from './types';

// Provider secrets and agents' tokens, encrypted before they reach the database.
// MLS_ENCRYPTION_KEY: 32 bytes in base64. To rotate it, move the old value to
// MLS_ENCRYPTION_KEY_PREVIOUS; every value is rewritten with the new key as it is saved.
function keys(): Buffer[] {
  const found = [process.env.MLS_ENCRYPTION_KEY, process.env.MLS_ENCRYPTION_KEY_PREVIOUS]
    .filter(Boolean).map((value) => Buffer.from(value!, 'base64'));
  if (!found.length || found.some((key) => key.length !== 32)) throw new MlsError('config', 'MLS_ENCRYPTION_KEY absente ou invalide (32 octets en base64)');
  return found;
}
export const encryptionReady = () => { try { return keys().length > 0; } catch { return false; } };

/** `context` ties the value to its owner: moved to another row, it no longer opens. */
export function encrypt(text: string, context: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keys()[0], iv).setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
}

export function decrypt(value: string, context: string): string {
  const [version, iv, tag, body] = value.split('.');
  if (version === 'v1') for (const key of keys()) {
    try {
      const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'), { authTagLength: 16 }).setAAD(Buffer.from(context));
      decipher.setAuthTag(Buffer.from(tag, 'base64url'));
      return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
    } catch { /* next key */ }
  }
  throw new MlsError('config', 'Secret illisible : la clé de chiffrement a changé');
}

export const randomToken = () => randomBytes(32).toString('base64url');
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const sameSecret = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
