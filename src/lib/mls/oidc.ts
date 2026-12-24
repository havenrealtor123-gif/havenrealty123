// Sign-in of an agent with their own Flexmls account, authorization code flow:
// https://sparkplatform.com/docs/authentication/openid_connect_authentication
// (state and nonce are documented there; PKCE and other scopes are not, so they are not sent).
import { request, type Client } from './http';
import { MlsError, type MlsConfig, type Tokens } from './types';

const AUTHORIZE = 'https://sparkplatform.com/openid/authorize';
const TOKEN = 'https://sparkplatform.com/openid/token';
const REVOKE = 'https://sparkplatform.com/openid/revoke';

export const redirectUri = (config: MlsConfig) => `${config.site_origin.replace(/\/+$/, '')}/api/mls/callback`;

export function authorizeUrl(config: MlsConfig, state: string, nonce: string): string {
  const query = new URLSearchParams({ client_id: config.client_id, scope: 'openid', response_type: 'code', redirect_uri: redirectUri(config), state, nonce });
  // In demo mode the consent page is HAVEN's own, clearly marked as such.
  return config.mode === 'demo' ? `${config.site_origin.replace(/\/+$/, '')}/mls-demo?${query}` : `${AUTHORIZE}?${query}`;
}

function read(body: unknown): Tokens {
  const data = body as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown; id_token?: unknown } | null;
  if (typeof data?.access_token !== 'string' || !data.access_token) throw new MlsError('invalid', 'Jeton absent de la réponse');
  const life = Number(data.expires_in) || 86400;
  return {
    access: data.access_token,
    refresh: typeof data.refresh_token === 'string' ? data.refresh_token : '',
    expiresAt: new Date(Date.now() + life * 1000).toISOString(),
    idToken: typeof data.id_token === 'string' ? data.id_token : undefined,
  };
}

/** The id_token comes straight from the token endpoint over TLS, which vouches for its issuer (OpenID Connect Core 3.1.3.7). */
export function checkIdToken(token: string | undefined, nonce: string, clientId: string): void {
  const part = token?.split('.')[1];
  if (!part) return; // Spark does not document its content; state and the account call still apply.
  let claims: { nonce?: unknown; aud?: unknown };
  try { claims = JSON.parse(Buffer.from(part, 'base64url').toString('utf8')); } catch { return; }
  if (claims.nonce !== undefined && claims.nonce !== nonce) throw new MlsError('auth', 'Nonce différent');
  if (claims.aud !== undefined && ![claims.aud].flat().includes(clientId)) throw new MlsError('auth', 'Jeton émis pour une autre application');
}

export const exchangeCode = async (client: Client, config: MlsConfig, secret: string, code: string) =>
  read(await request(client, TOKEN, { json: { client_id: config.client_id, client_secret: secret, grant_type: 'authorization_code', code, redirect_uri: redirectUri(config) } }));

export async function refreshTokens(client: Client, config: MlsConfig, secret: string, refresh: string): Promise<Tokens> {
  try {
    const next = read(await request(client, TOKEN, { json: { client_id: config.client_id, client_secret: secret, grant_type: 'refresh_token', refresh_token: refresh } }));
    return { ...next, refresh: next.refresh || refresh };
  } catch (error) {
    // A refused refresh token means the agent has to sign in again.
    if (error instanceof MlsError && ['auth', 'invalid', 'permission', 'expired'].includes(error.kind)) throw new MlsError('expired', error.detail);
    throw error;
  }
}

/** Best effort: the local copy is deleted whatever happens. */
export async function revokeToken(client: Client, config: MlsConfig, secret: string, token: string): Promise<boolean> {
  try { await request(client, REVOKE, { json: { client_id: config.client_id, client_secret: secret, token } }); return true; } catch { return false; }
}
