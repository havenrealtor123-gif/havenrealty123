import { MlsError } from './types';

export type Client = {
  fetch: typeof fetch;
  /** False once the request allowance of the current five minutes is spent. */
  allow: () => Promise<boolean>;
};

/** Spark API error codes: https://sparkplatform.com/docs/supporting_documentation/error_codes */
function failure(status: number, body: unknown, retryAfter: number): MlsError {
  const root = body as { D?: { Code?: number; Message?: string }; error?: unknown; error_description?: string } | null;
  const code = root?.D?.Code ?? 0;
  const text = `HTTP ${status}${code ? ` · ${code}` : ''} ${root?.D?.Message ?? root?.error_description ?? (typeof root?.error === 'string' ? root.error : '')}`.trim();
  if (code === 1020) return new MlsError('expired', text);
  if (status === 429 || code === 1550) return new MlsError('quota', text, retryAfter);
  if (status === 401 || root?.error === 'invalid_grant') return new MlsError('auth', text);
  if (status === 403 || code === 1500 || code === 1505) return new MlsError('permission', text);
  if (status >= 500) return new MlsError('unavailable', text, retryAfter);
  return new MlsError('invalid', text);
}

/** One JSON request. Returns null on 404. Never logs a header or a token. */
export async function request(client: Client, url: string, options: { token?: string; json?: unknown } = {}): Promise<unknown> {
  if (!(await client.allow())) throw new MlsError('quota', 'Limite HAVEN atteinte pour cette configuration', 300);
  const send = () => client.fetch(url, {
    method: options.json === undefined ? 'GET' : 'POST',
    headers: {
      Accept: 'application/json', 'User-Agent': 'HAVEN-MLS-Connect/1.0',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.json === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: options.json === undefined ? undefined : JSON.stringify(options.json),
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  let response: Response;
  try { response = await send(); } catch (error) {
    throw new MlsError('unavailable', error instanceof Error && error.name === 'TimeoutError' ? 'Délai dépassé' : 'Erreur réseau');
  }
  if (response.status === 404) return null;
  const text = await response.text();
  let body: unknown = null;
  if (text) try { body = JSON.parse(text); } catch { if (response.ok) throw new MlsError('invalid', 'Réponse illisible'); }
  if (!response.ok || (body as { D?: { Success?: boolean } } | null)?.D?.Success === false) {
    throw failure(response.ok ? 400 : response.status, body, Number(response.headers.get('retry-after')) || 0);
  }
  return body;
}
