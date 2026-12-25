// A local stand-in for Supabase: the real migrations on an in-memory Postgres
// (PGlite) behind the subset of the REST, Auth and Storage APIs the app uses.
// Roles and row level security are enforced by Postgres, as in production.
import http from 'node:http';
import fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

export const PUBLIC_KEY = 'fake-publishable-key';
export const SECRET_KEY = 'fake-secret-key';

export async function startFakeSupabase(port) {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, email text, created_at timestamptz default now(),
      raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
    create function auth.role() returns text language sql stable as $$ select current_user::text $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    -- Supabase grants everything by default: a forgotten revoke must fail here too.
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
    create schema storage;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid, bucket_id text, name text);
    alter table storage.objects enable row level security;
    create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1,'/') $$;
  `);
  const folder = new URL('../supabase/migrations/', import.meta.url);
  for (const file of (await fs.readdir(folder)).filter((name) => name.endsWith('.sql')).sort()) await db.exec(await fs.readFile(new URL(file, folder), 'utf8'));

  const users = new Map(); // email -> { id, email, password }
  const files = new Map(); // "bucket/path" -> { bytes, mime, id, created }
  const unsupported = [];
  const id = (name) => { if (!/^[a-z_][a-z0-9_]*$/i.test(name)) throw new Error(`bad identifier ${name}`); return `"${name}"`; };
  const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const user = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' });
  const split = (text) => { const out = []; let depth = 0, part = ''; for (const c of text) { if (c === '(') depth++; if (c === ')') depth--; if (c === ',' && !depth) { out.push(part); part = ''; } else part += c; } if (part.trim()) out.push(part); return out.map((s) => s.trim()); };

  const columns = (select) => split(select || '*').map((item) => {
    const embed = /^([a-z_]+)\((.*)\)$/s.exec(item);
    if (!embed) return item === '*' ? 't.*' : `t.${id(item)}`;
    const key = { tenants: 'tenant_id', templates: 'template_id' }[embed[1]];
    if (!key) throw new Error(`embed ${embed[1]}`);
    const inner = embed[2].trim() === '*' ? 'to_jsonb(e)' : `jsonb_build_object(${split(embed[2]).map((c) => `'${c}', e.${id(c)}`).join(',')})`;
    return `(select ${inner} from public.${id(embed[1])} e where e.id = t.${id(key)}) as ${id(embed[1])}`;
  }).join(', ');
  const OPS = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike' };
  const condition = (column, expression, params) => {
    const [, not, op, value] = /^(not\.)?([a-z]+)\.(.*)$/s.exec(expression) ?? [];
    let sql;
    if (OPS[op]) { params.push(op.includes('like') ? value.replaceAll('*', '%') : value); sql = `t.${id(column)} ${OPS[op]} $${params.length}`; }
    else if (op === 'is') sql = `t.${id(column)} is ${{ null: 'null', true: 'true', false: 'false' }[value]}`;
    else if (op === 'in') { const values = value.slice(1, -1).match(/"[^"]*"|[^,]+/g) ?? []; sql = values.length ? `t.${id(column)}::text in (${values.map((v) => { params.push(v.replace(/^"|"$/g, '')); return `$${params.length}`; })})` : 'false'; }
    else throw new Error(`filter ${expression}`);
    return not ? `not (${sql})` : sql;
  };
  const where = (query, params) => {
    const parts = [];
    for (const [key, value] of query) {
      if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(key)) continue;
      if (key === 'or') parts.push(`(${split(value.slice(1, -1)).map((item) => { const dot = item.indexOf('.'); return condition(item.slice(0, dot), item.slice(dot + 1), params); }).join(' or ')})`);
      else parts.push(condition(key, value, params));
    }
    return parts.length ? ` where ${parts.join(' and ')}` : '';
  };

  const run = (role, sub, work) => db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [sub]);
    await tx.exec(`set local role ${role}`);
    return work(tx);
  });

  async function rest(request, url, role, sub, body) {
    const name = url.pathname.slice('/rest/v1/'.length);
    const prefer = request.headers.prefer ?? '';
    const wantsOne = (request.headers.accept ?? '').includes('vnd.pgrst.object');
    return run(role, sub, async (tx) => {
      if (name.startsWith('rpc/')) {
        const fn = name.slice(4);
        const args = body ? JSON.parse(body) : {};
        const { rows: found } = await tx.query(`select p.oid::regprocedure::text sig, p.proretset, p.prorettype::regtype::text ret, p.proargnames names,
          (select array_agg(format_type(x, null) order by o) from unnest(p.proargtypes) with ordinality u(x, o)) types
          from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where n.nspname='public' and p.proname=$1`, [fn]);
        const match = found.find((f) => Object.keys(args).every((key) => (f.names ?? []).slice(0, f.types?.length ?? 0).includes(key)));
        if (!match) return { status: 404, json: { code: 'PGRST202', message: `Could not find the function public.${fn}` } };
        const params = [];
        const call = `public.${id(fn)}(${Object.entries(args).map(([key, value]) => { const type = match.types[match.names.indexOf(key)]; params.push(value !== null && typeof value === 'object' ? JSON.stringify(value) : value); return `${id(key)} => $${params.length}::${type}`; }).join(', ')})`;
        if (match.ret === 'void') { await tx.query(`select ${call}`, params); return { status: 204 }; }
        const { rows } = await tx.query(match.proretset ? `select coalesce(jsonb_agg(to_jsonb(r)),'[]')::text v from ${call} r` : `select to_jsonb(${call})::text v`, params);
        return { status: 200, text: rows[0].v ?? 'null' };
      }
      const table = `public.${id(name)}`;
      const params = [];
      const list = columns(url.searchParams.get('select'));
      const back = prefer.includes('return=representation');
      let sql, total = null;
      if (request.method === 'GET' || request.method === 'HEAD') {
        const filter = where(url.searchParams, params);
        if (prefer.includes('count=exact')) total = (await tx.query(`select count(*)::int n from ${table} t${filter}`, params)).rows[0].n;
        if (request.method === 'HEAD') return { status: 200, total, count: 0 };
        const order = url.searchParams.get('order');
        sql = `select ${list} from ${table} t${filter}`;
        if (order) sql += ` order by ${order.split(',').map((o) => { const [column, ...rest] = o.split('.'); return `t.${id(column)}${rest.includes('desc') ? ' desc' : ' asc'}${rest.includes('nullslast') ? ' nulls last' : rest.includes('nullsfirst') ? ' nulls first' : ''}`; }).join(', ')}`;
        if (url.searchParams.get('limit')) sql += ` limit ${Number(url.searchParams.get('limit'))}`;
        if (url.searchParams.get('offset')) sql += ` offset ${Number(url.searchParams.get('offset'))}`;
        const { rows } = await tx.query(`select coalesce(jsonb_agg(to_jsonb(r)),'[]')::text v from (${sql}) r`, params);
        return finish(rows[0].v, wantsOne, total, 200);
      }
      const data = body ? JSON.parse(body) : null;
      if (request.method === 'POST') {
        const items = Array.isArray(data) ? data : [data];
        const keys = [...new Set(items.flatMap(Object.keys))].map(id);
        params.push(JSON.stringify(items));
        sql = `insert into ${table} as t (${keys}) select ${keys} from jsonb_populate_recordset(null::${table}, $1::jsonb)`;
        if (prefer.includes('resolution=')) {
          const target = (url.searchParams.get('on_conflict') || 'id').split(',').map(id);
          sql += ` on conflict (${target}) do ${prefer.includes('merge') ? `update set ${keys.map((k) => `${k} = excluded.${k}`)}` : 'nothing'}`;
        }
      } else if (request.method === 'PATCH') {
        params.push(JSON.stringify(data));
        sql = `update ${table} as t set ${Object.keys(data).map((k) => `${id(k)} = x.${id(k)}`)} from jsonb_populate_record(null::${table}, $1::jsonb) x${where(url.searchParams, params)}`;
      } else sql = `delete from ${table} as t${where(url.searchParams, params)}`;
      if (!back) { await tx.query(sql, params); return { status: request.method === 'POST' ? 201 : 204 }; }
      const { rows } = await tx.query(`with r as (${sql} returning ${list}) select coalesce(jsonb_agg(to_jsonb(r)),'[]')::text v from r`, params);
      return finish(rows[0].v, wantsOne, null, request.method === 'POST' ? 201 : 200);
    });
  }
  const finish = (text, wantsOne, total, status) => {
    const rows = JSON.parse(text);
    if (wantsOne) return rows.length === 1 ? { status, json: rows[0] } : { status: 406, json: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${rows.length} rows` } };
    return { status, json: rows, total, count: rows.length };
  };

  async function storage(request, url, role, raw) {
    const path = decodeURIComponent(url.pathname.slice('/storage/v1/object/'.length));
    if (request.method === 'GET' && path.startsWith('sign/')) { const file = files.get(path.slice(5)); return file ? { status: 200, bytes: file.bytes, mime: file.mime } : { status: 404, json: { message: 'not found' } }; }
    // As in production here: Storage only works with the service key.
    if (role !== 'service_role') return { status: 400, json: { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' } };
    const json = () => JSON.parse(raw.toString() || '{}');
    if (request.method === 'POST' && path.startsWith('list/')) {
      const { prefix = '', limit = 100, offset = 0 } = json();
      const base = `${path.slice(5)}/${prefix}`.replace(/\/*$/, '/');
      const entries = new Map();
      for (const [key, file] of files) if (key.startsWith(base)) { const [first, ...rest] = key.slice(base.length).split('/'); entries.set(first, rest.length ? { name: first, id: null, metadata: null } : { name: first, id: file.id, created_at: file.created, updated_at: file.created, metadata: { mimetype: file.mime, size: file.bytes.length } }); }
      return { status: 200, json: [...entries.values()].sort((x, y) => (x.name < y.name ? -1 : 1)).slice(offset, offset + limit) };
    }
    if (request.method === 'POST' && path.startsWith('sign/')) {
      const rest = path.slice(5), { paths } = json();
      const sign = (key) => (files.has(key) ? `/object/sign/${key}?token=${randomUUID()}` : null);
      if (paths) return { status: 200, json: paths.map((p) => ({ path: p, signedURL: sign(`${rest}/${p}`), error: files.has(`${rest}/${p}`) ? null : 'Either the object does not exist or you do not have access to it' })) };
      return sign(rest) ? { status: 200, json: { signedURL: sign(rest) } } : { status: 400, json: { statusCode: '404', message: 'Object not found' } };
    }
    if (request.method === 'POST' && path === 'copy') {
      const { bucketId, sourceKey, destinationKey } = json();
      const file = files.get(`${bucketId}/${sourceKey}`);
      if (!file) return { status: 400, json: { statusCode: '404', message: 'Object not found' } };
      files.set(`${bucketId}/${destinationKey}`, { ...file, id: randomUUID() });
      return { status: 200, json: { Key: `${bucketId}/${destinationKey}` } };
    }
    if (request.method === 'DELETE') { for (const p of json().prefixes ?? []) files.delete(`${path}/${p}`); return { status: 200, json: [] }; }
    if (request.method === 'GET') { const file = files.get(path); return file ? { status: 200, bytes: file.bytes, mime: file.mime } : { status: 400, json: { statusCode: '404', message: 'Object not found' } }; }
    if (request.method === 'POST' || request.method === 'PUT') {
      let bytes = raw, mime = request.headers['content-type'];
      if (mime?.startsWith('multipart/')) { const form = await new Response(raw, { headers: { 'content-type': mime } }).formData(); const file = [...form.values()].find((v) => typeof v !== 'string'); bytes = Buffer.from(await file.arrayBuffer()); mime = file.type; }
      if (files.has(path) && request.headers['x-upsert'] !== 'true' && request.method === 'POST') return { status: 400, json: { statusCode: '409', message: 'The resource already exists' } };
      files.set(path, { bytes, mime, id: randomUUID(), created: new Date().toISOString() });
      return { status: 200, json: { Key: path, Id: randomUUID() } };
    }
    throw new Error(`storage ${request.method} ${path}`);
  }

  async function auth(request, url, bearer, raw) {
    const session = (u) => { const exp = Math.floor(Date.now() / 1000) + 3600; return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, role: 'authenticated', aud: 'authenticated', email: u.email, exp })}.${Buffer.from('signature').toString('base64url')}`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: u.id, user: user(u) }; };
    if (url.pathname.endsWith('/token')) {
      const input = JSON.parse(raw.toString());
      const u = input.refresh_token ? [...users.values()].find((x) => x.id === input.refresh_token) : users.get(input.email);
      return u && (input.refresh_token || u.password === input.password) ? { status: 200, json: session(u) } : { status: 400, json: { code: 'invalid_credentials', msg: 'Invalid login credentials' } };
    }
    if (url.pathname.endsWith('/user')) { const u = [...users.values()].find((x) => x.id === bearer); return u ? { status: 200, json: user(u) } : { status: 401, json: { msg: 'invalid JWT' } }; }
    if (url.pathname.endsWith('/logout')) return { status: 204 };
    throw new Error(`auth ${url.pathname}`);
  }

  const STYLE = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe9e2' } }] };
  const geocoded = [];
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, `http://127.0.0.1:${port}`);
    const chunks = []; for await (const chunk of request) chunks.push(chunk);
    const raw = Buffer.concat(chunks);
    const token = (request.headers.authorization ?? '').replace(/^Bearer /, '');
    let role = 'anon', sub = '';
    if (token === SECRET_KEY || (!token && request.headers.apikey === SECRET_KEY)) role = 'service_role';
    else if (token.split('.').length === 3) { role = 'authenticated'; sub = JSON.parse(Buffer.from(token.split('.')[1], 'base64url')).sub; }
    let result;
    try {
      if (request.method === 'OPTIONS') result = { status: 204 };
      else if (url.pathname === '/style.json') result = { status: 200, json: STYLE };
      else if (url.pathname === '/search') { geocoded.push({ q: url.searchParams.get('q'), agent: request.headers['user-agent'] }); result = { status: 200, json: [{ lat: '9.6', lon: '-13.6' }] }; }
      else if (url.pathname.startsWith('/rest/v1/')) result = await rest(request, url, role, sub, raw.toString());
      else if (url.pathname.startsWith('/storage/v1/')) result = await storage(request, url, role, raw);
      else if (url.pathname.startsWith('/auth/v1/')) result = await auth(request, url, sub, raw);
      else result = { status: 404, json: {} };
    } catch (error) {
      if (!error.code) unsupported.push(`${request.method} ${url.pathname}${url.search}: ${error.message}`);
      result = { status: error.code === '42501' ? 403 : 400, json: { code: error.code ?? 'FAKE', message: error.message } };
    }
    response.writeHead(result.status, {
      'x-supabase-api-version': '2024-01-01',
      'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*',
      'content-type': result.mime ?? 'application/json',
      ...(result.total != null ? { 'content-range': `${result.count ? `0-${result.count - 1}` : '*'}/${result.total}` } : {}),
    });
    response.end(result.bytes ?? result.text ?? (result.json === undefined ? undefined : JSON.stringify(result.json)));
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  return {
    db, files, unsupported, geocoded,
    addUser: async (userId, email, password) => {
      users.set(email, { id: userId, email, password });
      await db.query(`insert into auth.users(id,email,raw_app_meta_data) values ($1,$2,'{"haven_skip_auto_tenant":true}')`, [userId, email]);
    },
    stop: () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }),
  };
}
