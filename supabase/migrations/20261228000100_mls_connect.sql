begin;

-- HAVEN MLS Connect. Additive only: every existing row stays 'manual' and every
-- module is off until an administrator turns it on.
-- Rollback: supabase/rollback/20261228000100_mls_connect.sql

-- ---------------------------------------------------------------- Feature flags
create table public.feature_flags (
  key text primary key,
  mode text not null default 'off' check (mode in ('off', 'selected', 'on')),
  tenants uuid[] not null default '{}',
  updated_at timestamptz not null default now()
);
insert into public.feature_flags(key) values
  ('mls_connect'), ('mls_auth'), ('mls_sync'), ('mls_explorer'), ('property_search'), ('idx_connect'), ('smart_matching'), ('mls_ai');

create function public.haven_feature(flag text, target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.feature_flags f
    where f.key = flag and (f.mode = 'on' or (f.mode = 'selected' and target = any(f.tenants))))
$$;

-- ------------------------------------------------- Providers and configurations
create table public.mls_providers (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  name text not null
);
insert into public.mls_providers values ('flexmls', 'Flexmls');

create table public.mls_configs (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null default 'flexmls' references public.mls_providers,
  name text not null check (length(btrim(name)) between 1 and 80),
  mode text not null default 'disabled' check (mode in ('disabled', 'demo', 'live')),
  adapter text not null default 'spark' check (adapter in ('spark', 'reso')),
  auth_method text not null default 'oidc' check (auth_method in ('oidc', 'token')),
  -- Spark: "No data pulled with a Private API key should ever be displayed publicly".
  api_role text not null default 'private' check (api_role in ('private', 'idx', 'vow')),
  client_id text not null default '',
  site_origin text not null default '',
  replication boolean not null default false,
  shared_catalog boolean not null default false,
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  mapping jsonb not null default '{}' check (jsonb_typeof(mapping) = 'object'),
  tenants uuid[] not null default '{}',
  own_minutes int not null default 15 check (own_minutes between 5 and 1440),
  saved_minutes int not null default 30 check (saved_minutes between 5 and 1440),
  reconcile_hours int not null default 12 check (reconcile_hours between 1 and 20),
  quota int not null default 1500 check (quota between 10 and 100000),
  allow_publication boolean not null default false,
  allow_idx_search boolean not null default false,
  allow_ai boolean not null default false,
  license_reference text not null default '',
  license_until date,
  capabilities jsonb not null default '{}',
  demo jsonb not null default '{}',
  tested_at timestamptz,
  test_message text not null default '',
  suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mls_public_needs_idx check (not (allow_publication or allow_idx_search) or api_role = 'idx'),
  constraint mls_rights_need_proof check (not (allow_publication or allow_idx_search or allow_ai) or btrim(license_reference) <> ''),
  constraint mls_demo_is_isolated check (mode <> 'demo' or cardinality(tenants) > 0),
  constraint mls_live_is_tested check (mode <> 'live' or tested_at is not null),
  constraint mls_token_is_single check (auth_method <> 'token' or mode <> 'live' or cardinality(tenants) = 1)
);

create table public.mls_connections (
  id uuid primary key default gen_random_uuid(),
  config_id uuid not null references public.mls_configs on delete cascade,
  tenant_id uuid not null references public.tenants on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  status text not null default 'active' check (status in ('active', 'expired', 'error')),
  account_id text not null default '',
  account_name text not null default '',
  mls_id text not null default '',
  mls_name text not null default '',
  auto_sync boolean not null default true,
  cursor_at timestamptz,
  last_sync_at timestamptz,
  last_reconcile_at timestamptz,
  last_saved_at timestamptz,
  last_error text not null default '',
  token_expires_at timestamptz,
  refresh_lock timestamptz,
  created_at timestamptz not null default now(),
  unique (config_id, tenant_id, user_id)
);
create index mls_connections_tenant on public.mls_connections(tenant_id);

-- Encrypted by the application (AES-256-GCM); the key is not in the database.
create table public.mls_secrets (
  config_id uuid references public.mls_configs on delete cascade,
  connection_id uuid references public.mls_connections on delete cascade,
  name text not null,
  ciphertext text not null check (ciphertext like 'v1.%'),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(config_id, connection_id) = 1)
);
create unique index mls_secrets_config on public.mls_secrets(config_id, name);
create unique index mls_secrets_connection on public.mls_secrets(connection_id, name);

create table public.mls_oauth_states (
  state_hash text primary key,
  nonce text not null,
  config_id uuid not null references public.mls_configs on delete cascade,
  tenant_id uuid not null references public.tenants on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  expires_at timestamptz not null default now() + interval '10 minutes'
);

-- -------------------------------------- Followed listings (never the whole MLS)
create table public.mls_listings (
  id uuid primary key default gen_random_uuid(),
  config_id uuid not null references public.mls_configs on delete cascade,
  scope text not null, -- 'shared', or the tenant when the licence forbids sharing
  mls_id text not null,
  listing_key text not null,
  data jsonb, -- emptied when the storage right runs out; the reference stays
  modified_at timestamptz,
  fetched_at timestamptz,
  expires_at timestamptz,
  unique (config_id, scope, mls_id, listing_key)
);
create index mls_listings_expiry on public.mls_listings(expires_at) where data is not null;

create table public.agent_mls_listings (
  tenant_id uuid not null references public.tenants on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  listing_id uuid not null references public.mls_listings on delete cascade,
  note text not null default '' check (length(note) <= 2000),
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id, listing_id)
);
create index agent_mls_listings_listing on public.agent_mls_listings(listing_id);

create table public.lead_properties (
  tenant_id uuid not null,
  lead_id uuid not null,
  listing_id uuid not null references public.mls_listings on delete cascade,
  created_by uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (tenant_id, lead_id, listing_id),
  foreign key (tenant_id, lead_id) references public.leads on delete cascade
);
create index lead_properties_listing on public.lead_properties(listing_id);

create table public.mls_saved_searches (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  query text not null check (length(query) <= 2000),
  created_at timestamptz not null default now()
);
create index mls_saved_searches_owner on public.mls_saved_searches(tenant_id, user_id);

-- ------------------------------------------------- Queue, journal, request count
create table public.mls_sync_jobs (
  id bigint generated always as identity primary key,
  connection_id uuid not null references public.mls_connections on delete cascade,
  kind text not null check (kind in ('own', 'reconcile', 'saved')),
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  state jsonb not null default '{}', -- checkpoint, to resume after an interruption
  stats jsonb not null default '{}',
  attempts int not null default 0,
  run_after timestamptz not null default now(),
  locked_until timestamptz,
  error text not null default '',
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create unique index mls_sync_jobs_once on public.mls_sync_jobs(connection_id, kind) where status in ('queued', 'running');
create unique index mls_sync_jobs_single on public.mls_sync_jobs(connection_id) where status = 'running';
create index mls_sync_jobs_queue on public.mls_sync_jobs(run_after, id) where status = 'queued';
create index mls_sync_jobs_leases on public.mls_sync_jobs(locked_until) where status = 'running';
create index mls_sync_jobs_recent on public.mls_sync_jobs(connection_id, id desc);

create table public.mls_logs (
  id bigint generated always as identity primary key,
  config_id uuid references public.mls_configs on delete set null,
  connection_id uuid references public.mls_connections on delete set null,
  actor uuid references auth.users on delete set null,
  level text not null default 'info' check (level in ('info', 'warning', 'error')),
  event text not null,
  message text not null default '' check (length(message) <= 500),
  created_at timestamptz not null default now()
);
create index mls_logs_recent on public.mls_logs(created_at desc);

create table public.mls_api_usage (
  config_id uuid not null references public.mls_configs on delete cascade,
  bucket timestamptz not null,
  calls int not null default 0,
  primary key (config_id, bucket)
);

-- ------------------------------------------------------ Website and alerts
create table public.mls_site_settings (
  tenant_id uuid primary key references public.tenants on delete cascade,
  site_mode text not null default 'standard' check (site_mode in ('standard', 'idx')),
  search_form boolean not null default true,
  alerts boolean not null default true,
  auto_publish boolean not null default false
);

create table public.property_alerts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  lead_id uuid not null,
  query text not null check (length(query) <= 2000),
  lang text not null default 'fr' check (lang in ('fr', 'en')),
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  consent_at timestamptz not null,
  consent_text text not null,
  active boolean not null default true,
  unsubscribed_at timestamptz,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, lead_id) references public.leads on delete cascade
);
create unique index property_alerts_once on public.property_alerts(tenant_id, lead_id, md5(query)) where active;
create index property_alerts_due on public.property_alerts(checked_at nulls first) where active;

create table public.property_alert_hits (
  alert_id uuid not null references public.property_alerts on delete cascade,
  listing_ref text not null,
  is_new boolean not null default true, -- false: already online when the alert was created
  created_at timestamptz not null default now(),
  emailed_at timestamptz,
  primary key (alert_id, listing_ref)
);

-- ---------------------------------------------- Provenance of the CRM listings
alter table public.properties
  add column source text not null default 'manual',
  add column mls_connection_id uuid references public.mls_connections on delete cascade,
  add column mls_id text,
  add column mls_key text,
  add column mls_number text,
  add column mls_modified_at timestamptz,
  add column mls_seen_at timestamptz,
  add column mls_expires_at timestamptz,
  add column mls_data jsonb,
  add constraint properties_source_check check ((source = 'manual') = (mls_connection_id is null));
create index properties_mls_connection on public.properties(mls_connection_id) where mls_connection_id is not null;

-- May listings of this connection appear on a public site, right now?
create function public.haven_mls_publishable(connection uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.mls_connections c join public.mls_configs g on g.id = c.config_id
    where c.id = connection and g.mode in ('demo', 'live') and not g.suspended
      and g.api_role = 'idx' and g.allow_publication
      and (g.license_until is null or g.license_until >= current_date)
      and (cardinality(g.tenants) = 0 or c.tenant_id = any(g.tenants))
      and public.haven_feature('mls_connect', c.tenant_id)
  )
$$;

-- An MLS listing is owned by its source: members may only publish it, and only
-- with the rights. Runs as the caller, so that current_user tells who writes.
create function public.haven_guard_mls_listing()
returns trigger language plpgsql set search_path = '' as $$
declare member boolean := current_user in ('authenticated', 'anon');
begin
  if tg_op = 'DELETE' then
    if member and old.source <> 'manual' then raise exception 'MLS_READ_ONLY' using errcode = '42501'; end if;
    return old;
  end if;
  if member then
    if tg_op = 'INSERT' then
      if new.source <> 'manual' or new.mls_data is not null then raise exception 'MLS_READ_ONLY' using errcode = '42501'; end if;
    elsif old.source <> new.source or (old.source = 'manual' and new.mls_data is not null)
      or (old.source <> 'manual' and to_jsonb(old) - '{published,history,views,favorites}'::text[] <> to_jsonb(new) - '{published,history,views,favorites}'::text[]) then
      raise exception 'MLS_READ_ONLY' using errcode = '42501';
    end if;
  end if;
  if new.source <> 'manual' and new.published and not public.haven_mls_publishable(new.mls_connection_id) then
    if member and (tg_op = 'INSERT' or not old.published) then raise exception 'MLS_NOT_PUBLISHABLE' using errcode = '42501'; end if;
    if not member then new.published := false; end if;
  end if;
  return new;
end $$;
create trigger haven_guard_mls_listing before insert or update or delete on public.properties
  for each row execute function public.haven_guard_mls_listing();

-- Public functions: same bodies as before, plus the rights and freshness of MLS
-- listings, checked at every display. Manual listings are not affected.
create or replace function public.haven_public_listings(target uuid)
returns table(
  id text, address text, city text, transaction text, price numeric,
  surface numeric, bedrooms integer, type text, description text
)
language sql stable security definer set search_path = '' as $$
  select x.id, x.shown, x.city, x.transaction, x.price, x.surface, x.bedrooms, x.type, x.description
  from (
    select p.*, case when p.location_mode = 'area'
      then coalesce(nullif(btrim(p.neighborhood), ''), nullif(btrim(p.title), ''), p.type)
      else p.address end as shown
    from public.properties p
    join public.tenants t on t.id = p.tenant_id
    where p.tenant_id = target and t.active and p.published and p.status in ('Actif', 'Sous contrat')
      and (p.source = 'manual' or (p.mls_expires_at > now() and public.haven_mls_publishable(p.mls_connection_id)))
  ) x
  order by x.city, x.shown
$$;

create or replace function public.haven_public_site(request_slug text, request_host text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('slug',s.slug,'content',s.published,'renderer',v.renderer,'version',v.version,'order',v.section_order,
    'properties',coalesce((
      select jsonb_agg(jsonb_build_object('id',p.id,
        'address',case when p.location_mode = 'area' then coalesce(nullif(btrim(p.neighborhood), ''), nullif(btrim(p.title), ''), p.type) else p.address end,
        'city',p.city,'transaction',p.transaction,'price',p.price,
        'details',case when p.location_mode = 'area' then '{}'::jsonb else p.public_details end) order by p.id)
      -- No room for the MLS notices in this format: manual listings only.
      from public.properties p where p.tenant_id=s.tenant_id and p.published and p.status in ('Actif','Sous contrat') and p.source = 'manual'
    ),'[]'::jsonb))
  from public.sites s join public.tenants t on t.id=s.tenant_id
  join public.template_versions v on (v.template_id,v.version)=(s.template_id,s.template_version)
  where s.enabled and not s.suspended and t.active and (
    (request_host is null and s.slug=request_slug) or
    (request_host is not null and t.plan >= 'Premium' and exists(
      select 1 from public.domains d where d.tenant_id=s.tenant_id and d.verified and d.hostname=lower(request_host)
    ))
  );
$$;

create or replace function public.haven_public_micropage_listings(target uuid)
returns table(
  id text, title text, address text, city text, neighborhood text, transaction text, type text, price numeric,
  surface numeric, rooms integer, bedrooms integer, baths numeric, description text,
  location_mode text, latitude double precision, longitude double precision
)
language sql stable security definer set search_path = '' as $$
  select p.id, p.title, case when p.location_mode = 'exact' then p.address end, p.city, p.neighborhood,
    p.transaction, p.type, p.price, p.surface, p.rooms, p.bedrooms, p.baths, p.description, p.location_mode,
    case when p.location_mode = 'exact' then p.latitude else round(p.area_latitude::numeric, 3)::double precision end,
    case when p.location_mode = 'exact' then p.longitude else round(p.area_longitude::numeric, 3)::double precision end
  from public.properties p
  join public.tenants t on t.id = p.tenant_id
  where p.tenant_id = target and t.active and p.published and p.status in ('Actif', 'Sous contrat')
    and (p.source = 'manual' or (p.mls_expires_at > now() and public.haven_mls_publishable(p.mls_connection_id)))
  order by p.created_at desc, p.id
$$;

-- ---------------------------------------------------------------- Sync functions
-- Insert or update one page of an agent's own listings. Safe to repeat: the id
-- comes from the provider, the MLS and the listing key.
create function public.mls_apply_listings(connection uuid, items jsonb, publish boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c record; item jsonb; old public.properties; v_events jsonb; v_open boolean;
  added int := 0; changed int := 0; same int := 0;
begin
  select n.id, n.tenant_id, g.api_role, g.replication, g.provider_id, g.mode into c
  from public.mls_connections n join public.mls_configs g on g.id = n.config_id where n.id = connection;
  if not found then raise exception 'Unknown connection' using errcode = '22023'; end if;
  for item in select value from jsonb_array_elements(items) loop
    select * into old from public.properties p where p.tenant_id = c.tenant_id and p.id = item->>'id' for update;
    if found and old.source = 'manual' then continue; end if; -- never over a manual listing
    -- The same listing through two keys (CRM and IDX): the public one keeps it.
    if found and old.mls_connection_id <> connection and c.api_role <> 'idx' then same := same + 1; continue; end if;
    v_open := item->>'status' in ('Actif', 'Sous contrat');
    v_events := '[]'::jsonb;
    if not found then
      added := added + 1;
      v_events := jsonb_build_array(jsonb_build_object('text', 'Importé depuis le MLS', 'at', to_jsonb(now())));
    else
      if old.price <> (item->>'price')::numeric and old.mls_data <> '{}'::jsonb then
        v_events := v_events || jsonb_build_object('text', 'Prix modifié dans le MLS : ' || trim_scale(old.price) || ' → ' || trim_scale((item->>'price')::numeric), 'at', to_jsonb(now()));
      end if;
      if old.status <> item->>'status' then
        v_events := v_events || jsonb_build_object('text', 'Statut dans le MLS : ' || (item->>'status'), 'at', to_jsonb(now()));
      end if;
      if old.mls_modified_at is distinct from (item->>'modified_at')::timestamptz or old.mls_data = '{}'::jsonb then changed := changed + 1; else same := same + 1; end if;
    end if;
    insert into public.properties as p (
      tenant_id, id, address, city, state, zip, neighborhood, title, type, transaction, status, price, surface, bedrooms, baths,
      description, features, location_mode, latitude, longitude, published, history,
      source, mls_connection_id, mls_id, mls_key, mls_number, mls_modified_at, mls_seen_at, mls_expires_at, mls_data)
    values (
      c.tenant_id, item->>'id', item->>'address', item->>'city', coalesce(item->>'state', ''), coalesce(item->>'zip', ''),
      left(coalesce(item->>'neighborhood', ''), 80), '', item->>'type', item->>'transaction', item->>'status', (item->>'price')::numeric,
      (item->>'surface')::numeric, (item->>'bedrooms')::int, (item->>'baths')::numeric, coalesce(item->>'description', ''),
      coalesce((select array_agg(x) from jsonb_array_elements_text(item->'features') x), '{}'),
      item->>'location_mode', (item->>'latitude')::float8, (item->>'longitude')::float8,
      publish and v_open and public.haven_mls_publishable(connection), v_events,
      case when c.mode = 'demo' then 'demo' else c.provider_id end, connection, item->>'mls_id', item->>'key', item->>'number',
      (item->>'modified_at')::timestamptz, clock_timestamp(), now() + case when c.replication then interval '72 hours' else interval '24 hours' end, item->'data')
    on conflict (tenant_id, id) do update set
      address = excluded.address, city = excluded.city, state = excluded.state, zip = excluded.zip, neighborhood = excluded.neighborhood,
      type = excluded.type, transaction = excluded.transaction, status = excluded.status, price = excluded.price, surface = excluded.surface,
      bedrooms = excluded.bedrooms, baths = excluded.baths, description = excluded.description, features = excluded.features,
      location_mode = excluded.location_mode, latitude = excluded.latitude, longitude = excluded.longitude,
      published = p.published and v_open, history = p.history || v_events, source = excluded.source,
      mls_connection_id = excluded.mls_connection_id, mls_id = excluded.mls_id, mls_key = excluded.mls_key, mls_number = excluded.mls_number,
      mls_modified_at = excluded.mls_modified_at, mls_seen_at = excluded.mls_seen_at, mls_expires_at = excluded.mls_expires_at, mls_data = excluded.mls_data;
  end loop;
  return jsonb_build_object('added', added, 'changed', changed, 'same', same);
end $$;

-- After a complete pass only: remove what the MLS no longer returns.
create function public.mls_remove_unseen(connection uuid, since timestamptz)
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.properties p where p.mls_connection_id = connection and p.source <> 'manual' and p.mls_seen_at < since;
  get diagnostics n = row_count;
  return n;
end $$;

create function public.mls_enqueue_due()
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into public.mls_sync_jobs(connection_id, kind)
  select c.id, k.kind
  from public.mls_connections c join public.mls_configs g on g.id = c.config_id
  cross join lateral (values
    ('reconcile', c.last_reconcile_at is null or c.last_reconcile_at < now() - make_interval(hours => g.reconcile_hours)),
    ('own', c.cursor_at is not null and (c.last_sync_at is null or c.last_sync_at < now() - make_interval(mins => g.own_minutes))),
    ('saved', (c.last_saved_at is null or c.last_saved_at < now() - make_interval(mins => g.saved_minutes))
      and exists (select 1 from public.agent_mls_listings a join public.mls_listings l on l.id = a.listing_id
        where a.tenant_id = c.tenant_id and a.user_id = c.user_id and l.config_id = c.config_id))
  ) as k(kind, due)
  where k.due and c.status = 'active' and c.auto_sync and g.mode <> 'disabled' and not g.suspended
    and (cardinality(g.tenants) = 0 or c.tenant_id = any(g.tenants))
    and public.haven_feature('mls_connect', c.tenant_id) and public.haven_feature('mls_sync', c.tenant_id)
    -- A failed pass waits before it is tried again.
    and not exists (select 1 from public.mls_sync_jobs j where j.connection_id = c.id and j.kind = k.kind
      and j.status = 'failed' and j.finished_at > now() - interval '30 minutes')
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- One worker per job, one job per connection; an abandoned job is taken over
-- once its lease has run out.
create function public.mls_claim_job(only_connection uuid default null)
returns setof public.mls_sync_jobs language plpgsql security definer set search_path = '' as $$
declare picked bigint;
begin
  update public.mls_sync_jobs j set status = 'queued', locked_until = null where j.status = 'running' and j.locked_until < now();
  select j.id into picked from public.mls_sync_jobs j
  join public.mls_connections c on c.id = j.connection_id
  where j.status = 'queued' and j.run_after <= now() and (only_connection is null or j.connection_id = only_connection)
    and not exists (select 1 from public.mls_sync_jobs r where r.connection_id = j.connection_id and r.status = 'running')
  order by j.run_after, j.id limit 1 for update of j, c skip locked;
  if picked is null then return; end if;
  return query update public.mls_sync_jobs j set status = 'running', attempts = j.attempts + 1, locked_until = now() + interval '3 minutes'
    where j.id = picked returning j.*;
end $$;

create function public.mls_take_quota(config uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare allowed boolean;
begin
  insert into public.mls_api_usage as u values (config, date_bin('5 minutes', now(), 'epoch'), 1)
  on conflict (config_id, bucket) do update set calls = u.calls + 1
  returning u.calls <= (select g.quota from public.mls_configs g where g.id = config) into allowed;
  return allowed;
end $$;

-- End of a connection: its listings, tokens and jobs go with it.
create function public.mls_disconnect(connection uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.mls_connections;
begin
  delete from public.mls_connections n where n.id = connection returning * into c;
  if not found then return; end if;
  delete from public.agent_mls_listings a using public.mls_listings l
    where l.id = a.listing_id and l.config_id = c.config_id and a.tenant_id = c.tenant_id and a.user_id = c.user_id;
  delete from public.lead_properties a using public.mls_listings l
    where l.id = a.listing_id and l.config_id = c.config_id and a.tenant_id = c.tenant_id and a.created_by = c.user_id;
  perform public.mls_purge();
end $$;

-- Data past its storage right is emptied (24 h without a replication right);
-- what the agent did with the listing (publication, requests) is kept.
create function public.mls_purge()
returns void language sql security definer set search_path = '' as $$
  update public.properties set address = 'Annonce MLS à resynchroniser', description = '', price = 0, surface = null, bedrooms = null,
    baths = null, zip = '', neighborhood = '', features = '{}', latitude = null, longitude = null, mls_modified_at = null, mls_data = '{}'
    where source <> 'manual' and mls_expires_at < now() and mls_data <> '{}';
  update public.mls_listings set data = null where expires_at < now() and data is not null;
  delete from public.mls_listings l
    where not exists (select 1 from public.agent_mls_listings a where a.listing_id = l.id)
      and not exists (select 1 from public.lead_properties a where a.listing_id = l.id);
  delete from public.mls_oauth_states where expires_at < now();
  delete from public.mls_api_usage where bucket < now() - interval '7 days';
  delete from public.mls_logs where created_at < now() - interval '90 days';
  delete from public.mls_sync_jobs where status in ('done', 'failed') and finished_at < now() - interval '30 days';
$$;

-- "Alert me": same lead rules and hourly limit as the other public forms.
create function public.haven_public_alert(
  target uuid, visitor text, contact_name text, contact_email text, contact_phone text, search text, consent text, language text
) returns text language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(btrim(coalesce(contact_email, ''))); v_name text := btrim(coalesce(contact_name, '')); v_lead uuid; v_alert uuid;
begin
  if not public.haven_feature('smart_matching', target) or not exists (
    select 1 from public.tenants t join public.sites s on s.tenant_id = t.id
    left join public.mls_site_settings m on m.tenant_id = t.id
    where t.id = target and t.active and not s.suspended and coalesce((t.website->>'enabled')::boolean, true) and coalesce(m.alerts, true)
  ) then raise exception 'Alerts unavailable' using errcode = '42501'; end if;
  if v_name = '' or length(v_name) > 120 or length(v_email) > 160 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or btrim(coalesce(consent, '')) = '' then
    raise exception 'Invalid alert' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext(target::text || coalesce(visitor, '')));
  if (select count(*) from public.public_form_hits h where h.tenant_id = target and h.visitor = haven_public_alert.visitor
      and h.created_at > now() - interval '1 hour') >= 5 then return 'limited'; end if;
  insert into public.public_form_hits(tenant_id, visitor) values (target, coalesce(haven_public_alert.visitor, ''));
  insert into public.leads as l (tenant_id, name, email, phone, source, details)
    values (target, v_name, v_email, left(btrim(coalesce(contact_phone, '')), 40), 'Vitrine', jsonb_build_object('created_at', to_jsonb(now())))
    on conflict (tenant_id, email) do update set phone = coalesce(nullif(l.phone, ''), excluded.phone)
    returning l.id into v_lead;
  insert into public.property_alerts(tenant_id, lead_id, query, lang, consent_at, consent_text)
    values (target, v_lead, search, case when language = 'en' then 'en' else 'fr' end, now(), left(consent, 500))
    on conflict do nothing returning id into v_alert;
  if v_alert is null then return 'known'; end if;
  update public.leads l set details = l.details || jsonb_build_object('history',
    (case when jsonb_typeof(l.details->'history') = 'array' then l.details->'history' else '[]'::jsonb end)
    || jsonb_build_array(jsonb_build_object('text', 'Alerte immobilière créée sur le site', 'at', to_jsonb(now()))))
    where l.tenant_id = target and l.id = v_lead;
  return v_alert::text;
end $$;

-- ------------------------------------------------------------------------ Rights
do $$
declare name text;
begin
  foreach name in array array['feature_flags','mls_providers','mls_configs','mls_connections','mls_secrets','mls_oauth_states','mls_listings',
    'agent_mls_listings','lead_properties','mls_saved_searches','mls_sync_jobs','mls_logs','mls_api_usage','mls_site_settings','property_alerts','property_alert_hits']
  loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from anon, authenticated', name);
    execute format('grant select, insert, update, delete on public.%I to service_role', name);
  end loop;
end $$;
grant usage, select on all sequences in schema public to service_role;

-- What members read directly. Configurations, tokens, jobs and logs: never.
grant select on public.mls_connections, public.mls_listings, public.agent_mls_listings, public.lead_properties,
  public.mls_saved_searches, public.mls_site_settings, public.property_alerts, public.property_alert_hits to authenticated;
create policy own_connection on public.mls_connections for select to authenticated
  using (user_id = auth.uid() and public.haven_access(tenant_id));
create policy own_follow on public.agent_mls_listings for select to authenticated
  using (user_id = auth.uid() and public.haven_access(tenant_id));
create policy own_searches on public.mls_saved_searches for select to authenticated
  using (user_id = auth.uid() and public.haven_access(tenant_id));
create policy tenant_read on public.lead_properties for select to authenticated using (public.haven_access(tenant_id));
create policy tenant_read on public.mls_site_settings for select to authenticated using (public.haven_access(tenant_id));
create policy tenant_read on public.property_alerts for select to authenticated using (public.haven_access(tenant_id));
create policy tenant_read on public.property_alert_hits for select to authenticated
  using (exists (select 1 from public.property_alerts a where a.id = alert_id and public.haven_access(a.tenant_id)));
create policy followed_read on public.mls_listings for select to authenticated using (
  exists (select 1 from public.agent_mls_listings a where a.listing_id = mls_listings.id and a.user_id = auth.uid() and public.haven_access(a.tenant_id))
  or exists (select 1 from public.lead_properties a where a.listing_id = mls_listings.id and public.haven_access(a.tenant_id)));

revoke all on function public.haven_feature(text, uuid), public.haven_mls_publishable(uuid), public.mls_apply_listings(uuid, jsonb, boolean),
  public.mls_remove_unseen(uuid, timestamptz), public.mls_enqueue_due(), public.mls_claim_job(uuid), public.mls_take_quota(uuid),
  public.mls_disconnect(uuid), public.mls_purge(), public.haven_public_alert(uuid, text, text, text, text, text, text, text),
  public.haven_guard_mls_listing() from public, anon, authenticated;
grant execute on function public.haven_feature(text, uuid), public.haven_mls_publishable(uuid) to authenticated, service_role;
grant execute on function public.mls_apply_listings(uuid, jsonb, boolean), public.mls_remove_unseen(uuid, timestamptz), public.mls_enqueue_due(),
  public.mls_claim_job(uuid), public.mls_take_quota(uuid), public.mls_disconnect(uuid), public.mls_purge(),
  public.haven_public_alert(uuid, text, text, text, text, text, text, text) to service_role;

commit;
