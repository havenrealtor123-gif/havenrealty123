-- Rollback of 20261229000100_idx_hardening.sql. Put the previous code back online first.
-- Sites in "IDX only" mode go back to the hybrid one; nothing else is lost.
begin;
drop trigger if exists haven_guard_mls_currency on public.agent_profiles;
drop function if exists public.haven_guard_mls_currency();
drop function if exists public.mls_take_public_quota(uuid, text);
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
  delete from public.mls_logs where created_at < now() - interval '90 days';
  delete from public.mls_sync_jobs where status in ('done', 'failed') and finished_at < now() - interval '30 days';
$$;
drop table if exists public.mls_visitor_usage;
alter table public.mls_configs drop constraint if exists mls_indexing_needs_rights, drop column if exists allow_indexing;
update public.mls_site_settings set site_mode = 'idx' where site_mode = 'idx_only';
alter table public.mls_site_settings drop constraint mls_site_settings_site_mode_check;
alter table public.mls_site_settings add constraint mls_site_settings_site_mode_check check (site_mode in ('standard', 'idx'));
commit;
