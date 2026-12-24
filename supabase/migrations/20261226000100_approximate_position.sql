-- A listing without an exact pin still shows on the map, as the approximate centre
-- of its town or neighbourhood. Same signature as before; no data is changed.
-- `location_mode` then reads 'area' (a circle, not a pin) while the address, which
-- the agent chose to publish, is still returned.
create or replace function public.haven_public_search_listings(target uuid)
returns table(
  id text, title text, address text, city text, neighborhood text, transaction text, type text, price numeric,
  surface numeric, rooms integer, bedrooms integer, baths numeric, description text,
  location_mode text, latitude double precision, longitude double precision,
  state text, zip text, features text[]
)
language sql stable security definer set search_path = '' as $$
  select l.id, l.title, l.address, l.city, l.neighborhood, l.transaction, l.type, l.price,
    l.surface, l.rooms, l.bedrooms, l.baths, l.description,
    case when l.latitude is null or l.longitude is null then 'area' else l.location_mode end,
    case when l.latitude is null or l.longitude is null then round(p.area_latitude::numeric, 3)::double precision else l.latitude end,
    case when l.latitude is null or l.longitude is null then round(p.area_longitude::numeric, 3)::double precision else l.longitude end,
    p.state, case when p.location_mode = 'exact' then p.zip end, p.features
  from public.haven_public_micropage_listings(target) l
  join public.properties p on p.tenant_id = target and p.id = l.id
  order by p.created_at desc, p.id
$$;
