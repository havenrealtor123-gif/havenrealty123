begin;

-- HAVEN IDX Connect: third search mode, right to be indexed by search engines,
-- request allowance for visitors, currency kept in step with the MLS.
-- Additive only; nothing changes for a tenant without a MLS.
-- Rollback: supabase/rollback/20261229000100_idx_hardening.sql

-- 'standard': the agent's listings. 'idx': the agent's, then the MLS. 'idx_only': the MLS alone.
alter table public.mls_site_settings drop constraint mls_site_settings_site_mode_check;
alter table public.mls_site_settings add constraint mls_site_settings_site_mode_check check (site_mode in ('standard', 'idx', 'idx_only'));

alter table public.mls_configs
  add column allow_indexing boolean not null default false,
  add constraint mls_indexing_needs_rights check (not allow_indexing or (api_role = 'idx' and btrim(license_reference) <> ''));

-- ------------------------------------------------- Requests made for visitors
create table public.mls_visitor_usage (
  config_id uuid not null references public.mls_configs on delete cascade,
  visitor text not null, -- keyed fingerprint, never an IP address
  bucket timestamptz not null,
  calls int not null default 0,
  primary key (config_id, bucket, visitor)
);
alter table public.mls_visitor_usage enable row level security;
revoke all on public.mls_visitor_usage from anon, authenticated;
grant select, insert, update, delete on public.mls_visitor_usage to service_role;

-- One visitor: 60 requests in five minutes. All visitors: 70 % of the allowance,
-- so that agents and synchronisation always keep the rest.
create function public.mls_take_public_quota(config uuid, visitor text)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v_bucket timestamptz := date_bin('5 minutes', now(), 'epoch'); v_mine int; v_all int; v_quota int;
begin
  insert into public.mls_visitor_usage as u values (config, left(coalesce(mls_take_public_quota.visitor, ''), 64), v_bucket, 1)
    on conflict (config_id, bucket, visitor) do update set calls = u.calls + 1 returning u.calls into v_mine;
  if v_mine > 60 then return 'visitor'; end if;
  select g.quota into v_quota from public.mls_configs g where g.id = config;
  select u.calls into v_all from public.mls_api_usage u where u.config_id = config and u.bucket = v_bucket;
  if coalesce(v_all, 0) >= floor(v_quota * 0.7) then return 'full'; end if;
  return case when public.mls_take_quota(config) then 'ok' else 'full' end;
end $$;
revoke all on function public.mls_take_public_quota(uuid, text) from public, anon, authenticated;
grant execute on function public.mls_take_public_quota(uuid, text) to service_role;

create or replace function public.mls_purge()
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
  delete from public.mls_visitor_usage where bucket < now() - interval '1 hour';
  delete from public.mls_logs where created_at < now() - interval '90 days';
  delete from public.mls_sync_jobs where status in ('done', 'failed') and finished_at < now() - interval '30 days';
$$;

-- -------------------------------------------------------------------- Currency
-- Amounts are stored without a currency: it is the one of the workspace's owner.
-- Once a MLS is connected, another currency would make every MLS price false.
create function public.haven_guard_mls_currency()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.currency is not distinct from old.currency then return new; end if;
  -- An upsert first proposes a new row filled with defaults; the update that follows is the one checked.
  if tg_op = 'INSERT' and exists (select 1 from public.agent_profiles p where p.user_id = new.user_id) then return new; end if;
  if exists (
    select 1 from public.mls_connections c join public.mls_configs g on g.id = c.config_id
    where g.currency <> coalesce(nullif(upper(btrim(new.currency)), ''), 'EUR') and new.user_id = (
      select m.user_id from public.tenant_members m join auth.users u on u.id = m.user_id
      where m.tenant_id = c.tenant_id and m.role = 'owner' order by u.created_at limit 1)
  ) then raise exception 'MLS_CURRENCY' using errcode = '22023'; end if;
  return new;
end $$;
revoke all on function public.haven_guard_mls_currency() from public, anon, authenticated;
create trigger haven_guard_mls_currency before insert or update on public.agent_profiles
  for each row execute function public.haven_guard_mls_currency();

commit;
