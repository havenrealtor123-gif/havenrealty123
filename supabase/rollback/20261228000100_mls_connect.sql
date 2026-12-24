-- Undoes supabase/migrations/20261228000100_mls_connect.sql completely.
-- Only for a full removal: turning the modules off in /admin already hides everything
-- and deletes nothing.
--
-- LOST: MLS configurations and tokens, listings copied from an MLS (they stay in the MLS),
-- followed listings and their notes, saved searches, visitor alerts, logs.
-- KEPT: every manual property, leads, tasks, inquiries, sites. An inquiry about an MLS
-- listing keeps its message; only its link to the property is emptied.
--
-- Back up first: see docs/mls/README.md, "Sauvegarde et retour arrière".
begin;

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
      from public.properties p where p.tenant_id=s.tenant_id and p.published and p.status in ('Actif','Sous contrat')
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
  order by p.created_at desc, p.id
$$;

drop trigger haven_guard_mls_listing on public.properties;
delete from public.properties where source <> 'manual';
alter table public.properties
  drop constraint properties_source_check,
  drop column source, drop column mls_connection_id, drop column mls_id, drop column mls_key, drop column mls_number,
  drop column mls_modified_at, drop column mls_seen_at, drop column mls_expires_at, drop column mls_data;

drop function public.haven_guard_mls_listing(), public.haven_public_alert(uuid, text, text, text, text, text, text, text),
  public.mls_purge(), public.mls_disconnect(uuid), public.mls_take_quota(uuid), public.mls_claim_job(uuid), public.mls_enqueue_due(),
  public.mls_remove_unseen(uuid, timestamptz), public.mls_apply_listings(uuid, jsonb, boolean);

drop policy followed_read on public.mls_listings;
drop table public.property_alert_hits, public.property_alerts, public.mls_site_settings, public.mls_api_usage, public.mls_logs,
  public.mls_sync_jobs, public.mls_saved_searches, public.lead_properties, public.agent_mls_listings, public.mls_listings,
  public.mls_oauth_states, public.mls_secrets, public.mls_connections, public.mls_configs, public.mls_providers;
drop function public.haven_mls_publishable(uuid), public.haven_feature(text, uuid);
drop table public.feature_flags;

-- Lets `supabase db push` apply the migration again later.
do $$ begin
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261228000100';
  end if;
end $$;

commit;
