-- Property search on the micropages. Additive only: one new column with a
-- default, and one new public projection beside the existing ones.
alter table public.properties
  add column if not exists features text[] not null default '{}'
  check (features <@ array['piscine','garage','jardin','bord-eau','neuf','cheminee','visite-libre','plain-pied']::text[]);

-- haven_public_micropage_listings, plus what the search needs. In 'area' mode the
-- address and the postal code are null, so no search can reveal them.
create or replace function public.haven_public_search_listings(target uuid)
returns table(
  id text, title text, address text, city text, neighborhood text, transaction text, type text, price numeric,
  surface numeric, rooms integer, bedrooms integer, baths numeric, description text,
  location_mode text, latitude double precision, longitude double precision,
  state text, zip text, features text[]
)
language sql stable security definer set search_path = '' as $$
  select l.*, p.state, case when p.location_mode = 'exact' then p.zip end, p.features
  from public.haven_public_micropage_listings(target) l
  join public.properties p on p.tenant_id = target and p.id = l.id
  order by p.created_at desc, p.id
$$;
revoke all on function public.haven_public_search_listings(uuid) from public;
grant execute on function public.haven_public_search_listings(uuid) to anon, authenticated, service_role;
