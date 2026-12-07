begin;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  new_tenant_id uuid;
  tenant_name text;
  site_slug text;
begin
  if new.raw_app_meta_data->>'haven_skip_auto_tenant' = 'true'
    or new.raw_user_meta_data->>'haven_skip_auto_tenant' = 'true' then
    return new;
  end if;

  tenant_name := coalesce(nullif(btrim(split_part(new.email, '@', 1)), ''), 'Mon agence');
  insert into public.tenants (name) values (tenant_name) returning id into new_tenant_id;
  site_slug := 'site-' || replace(new_tenant_id::text, '-', '');
  update public.tenants set website = jsonb_set(website, '{slug}', to_jsonb(site_slug), true)
    where id = new_tenant_id;
  insert into public.tenant_members (tenant_id, user_id, role)
    values (new_tenant_id, new.id, 'owner');
  insert into public.sites (tenant_id, slug, enabled)
    values (new_tenant_id, site_slug, true);
  return new;
end $$;

insert into public.sites (tenant_id, slug, enabled)
select t.id, 'site-' || replace(t.id::text, '-', ''), true
from public.tenants t
where not exists (select 1 from public.sites s where s.tenant_id = t.id);

update public.tenants t
set website = jsonb_set(t.website, '{slug}', to_jsonb(s.slug), true)
from public.sites s
where s.tenant_id = t.id and coalesce(t.website->>'slug', '') = '';

commit;
