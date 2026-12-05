begin;

-- Public storefront data. Properties/tenants are readable only by members under
-- RLS, and the service_role has no table grant on them, so expose a minimal,
-- safe public view through SECURITY DEFINER functions granted to anon: only an
-- active tenant's name and its published listings (published implies status in
-- Actif/Sous contrat), with public fields only.

create or replace function public.haven_public_tenant(target uuid)
returns text language sql stable security definer set search_path = '' as $$
  select t.name from public.tenants t where t.id = target and t.active
$$;

create or replace function public.haven_public_listings(target uuid)
returns table(
  id text,
  address text,
  city text,
  transaction text,
  price numeric,
  surface numeric,
  bedrooms integer,
  description text
)
language sql stable security definer set search_path = '' as $$
  select p.id, p.address, p.city, p.transaction, p.price, p.surface, p.bedrooms, p.description
  from public.properties p
  join public.tenants t on t.id = p.tenant_id
  where p.tenant_id = target and t.active and p.published and p.status in ('Actif', 'Sous contrat')
  order by p.city, p.address
$$;

revoke all on function public.haven_public_tenant(uuid), public.haven_public_listings(uuid) from public;
grant execute on function public.haven_public_tenant(uuid), public.haven_public_listings(uuid) to anon, authenticated;

commit;
