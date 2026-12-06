begin;

-- Storefront template wiring. The agent now picks a website model (Prestige /
-- Luxury / Modern / Minimal / Corporate) from the admin-published templates, and
-- that choice is stored as `layout` (the renderer id) inside tenants.website,
-- next to the rest of the site identity. The public storefront reads it to apply
-- the matching design. Default is 'prestige' so already-live sites that never
-- chose a model still render a real template instead of a blank page.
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
        'layout', coalesce(nullif(t.website->>'layout', ''), 'prestige'),
        'seoTitle', coalesce(t.website->>'seoTitle', ''),
        'seoDescription', coalesce(t.website->>'seoDescription', ''),
        'contact', coalesce((t.website->>'contact')::boolean, true),
        'visits', coalesce((t.website->>'visits')::boolean, true),
        'sellers', coalesce((t.website->>'sellers')::boolean, true),
        'showPhone', coalesce((t.website->>'showPhone')::boolean, false),
        'showEmail', coalesce((t.website->>'showEmail')::boolean, false),
        'phone', case when coalesce((t.website->>'showPhone')::boolean, false)
          then coalesce(btrim(t.website->>'publicPhone'), '') else '' end,
        'email', case when coalesce((t.website->>'showEmail')::boolean, false)
          then coalesce((
            select u.email from public.tenant_members m
            join auth.users u on u.id = m.user_id
            where m.tenant_id = t.id and m.role = 'owner'
            order by u.created_at limit 1
          ), '') else '' end
      )
    else null
  end
  from public.tenants t where t.id = target
$$;

revoke all on function public.haven_public_site_meta(uuid) from public;
grant execute on function public.haven_public_site_meta(uuid) to anon, authenticated;

-- Public listings now also expose the property type (Maison / Condo / …), shown
-- on the storefront property cards. Changing a function's return columns needs a
-- drop first; it is only ever called by the public vitrine, so this is safe.
drop function if exists public.haven_public_listings(uuid);
create function public.haven_public_listings(target uuid)
returns table(
  id text,
  address text,
  city text,
  transaction text,
  price numeric,
  surface numeric,
  bedrooms integer,
  type text,
  description text
)
language sql stable security definer set search_path = '' as $$
  select p.id, p.address, p.city, p.transaction, p.price, p.surface, p.bedrooms, p.type, p.description
  from public.properties p
  join public.tenants t on t.id = p.tenant_id
  where p.tenant_id = target and t.active and p.published and p.status in ('Actif', 'Sous contrat')
  order by p.city, p.address
$$;

revoke all on function public.haven_public_listings(uuid) from public;
grant execute on function public.haven_public_listings(uuid) to anon, authenticated;

commit;
