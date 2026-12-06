begin;

-- Storefront configuration for each tenant, edited from the "Mon site web" page.
-- Kept as one JSON object on the tenant so the whole site identity (headline,
-- presentation, accent colour, SEO, form options) and the locally-simulated
-- domain settings (sub-domain slug, custom domains, primary address) persist
-- without touching the richer sites/templates system.
alter table public.tenants
  add column if not exists website jsonb not null default '{}'::jsonb
  check (jsonb_typeof(website) = 'object');

-- Members who can edit (owner/editor) may update only the website column.
grant update(website) on public.tenants to authenticated;
create policy tenant_site_write on public.tenants
  for update to authenticated
  using (public.haven_access(id, true))
  with check (public.haven_access(id, true));

-- Public, read-only view of a tenant's site identity for the storefront.
-- Returns null when the site is explicitly disabled. A tenant that never
-- configured a site (empty object) is treated as enabled, which preserves the
-- existing storefront behaviour for already-live vitrines.
create or replace function public.haven_public_site_meta(target uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when t.active and coalesce((t.website->>'enabled')::boolean, true) then
      jsonb_build_object(
        'name', t.name,
        'title', coalesce(nullif(btrim(t.website->>'title'), ''), t.name),
        'tagline', coalesce(t.website->>'tagline', ''),
        'bio', coalesce(t.website->>'bio', ''),
        'accent', coalesce(nullif(t.website->>'accent', ''), '#3568e8'),
        'seoTitle', coalesce(t.website->>'seoTitle', ''),
        'seoDescription', coalesce(t.website->>'seoDescription', ''),
        'contact', coalesce((t.website->>'contact')::boolean, true),
        'visits', coalesce((t.website->>'visits')::boolean, true),
        'sellers', coalesce((t.website->>'sellers')::boolean, true),
        'showPhone', coalesce((t.website->>'showPhone')::boolean, false),
        'showEmail', coalesce((t.website->>'showEmail')::boolean, false)
      )
    else null
  end
  from public.tenants t where t.id = target
$$;

revoke all on function public.haven_public_site_meta(uuid) from public;
grant execute on function public.haven_public_site_meta(uuid) to anon, authenticated;

commit;
