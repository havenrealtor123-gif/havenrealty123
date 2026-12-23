begin;

-- =====================================================================
-- Micropage: a second public site type beside the "Site web complet".
-- Additive only: new columns have defaults, two checks are widened, no data
-- is removed. A tenant that never touches the feature keeps today's site.
-- =====================================================================

-- --- Properties: public title, area, rooms, position -------------------
alter table public.properties
  add column if not exists title text not null default '' check (length(title) <= 120),
  add column if not exists neighborhood text not null default '' check (length(neighborhood) <= 80),
  add column if not exists rooms integer check (rooms is null or rooms >= 0),
  -- 'exact' keeps the current behaviour; 'area' hides the address everywhere public.
  add column if not exists location_mode text not null default 'exact' check (location_mode in ('exact', 'area')),
  add column if not exists latitude double precision check (latitude between -90 and 90),
  add column if not exists longitude double precision check (longitude between -180 and 180),
  -- Centre of the area, placed separately: never derived from the exact position.
  add column if not exists area_latitude double precision check (area_latitude between -90 and 90),
  add column if not exists area_longitude double precision check (area_longitude between -180 and 180),
  add column if not exists created_at timestamptz not null default now();

-- Existing listings: recover the creation date from the activity journal.
update public.properties
set created_at = (history->0->>'at')::timestamptz
where history->0->>'at' ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$';

alter table public.properties drop constraint if exists properties_type_check;
alter table public.properties add constraint properties_type_check
  check (type in ('Maison', 'Condo', 'Townhouse', 'Appartement', 'Villa', 'Terrain'));

-- --- Inquiries: reason, wished slot and consent -------------------------
alter table public.inquiries
  add column if not exists details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object');

-- --- Template catalogue: micropages live next to the website models -----
alter table public.templates
  add column if not exists kind text not null default 'website' check (kind in ('website', 'micropage'));
alter table public.template_versions drop constraint if exists template_versions_renderer_check;
alter table public.template_versions add constraint template_versions_renderer_check
  check (renderer in ('prestige','luxury','modern','minimal','corporate','essentiel','immersion','carnet'));

-- Inserted as drafts: scripts/publish-micropage-models.mjs publishes them once
-- the code that understands them is deployed.
insert into public.templates(id, name, description, kind) values
  ('micropage-essentiel', 'Essentiel', 'Cartes blanches empilées, photo centrée et boutons clairs.', 'micropage'),
  ('micropage-immersion', 'Immersion', 'Portrait plein écran, fond sombre et biens à faire défiler.', 'micropage'),
  ('micropage-carnet', 'Carnet', 'Mise en page de magazine sur fond ivoire.', 'micropage')
on conflict (id) do nothing;
insert into public.template_versions(template_id, version, renderer, minimum_plan, status) values
  ('micropage-essentiel', 1, 'essentiel', 'Standard', 'draft'),
  ('micropage-immersion', 1, 'immersion', 'Standard', 'draft'),
  ('micropage-carnet', 1, 'carnet', 'Standard', 'draft')
on conflict do nothing;

-- --- One site type online at a time, on the same address ----------------
alter table public.sites
  add column if not exists site_type text not null default 'website' check (site_type in ('website', 'micropage'));

create table if not exists public.micropages (
  tenant_id uuid primary key references public.tenants on delete cascade,
  draft jsonb not null default '{}'::jsonb check (jsonb_typeof(draft) = 'object' and pg_column_size(draft) < 100000),
  published jsonb check (published is null or jsonb_typeof(published) = 'object'),
  template_id text,
  template_version int,
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  foreign key (template_id, template_version) references public.template_versions match full
);
alter table public.micropages enable row level security;
revoke all on public.micropages from anon, authenticated;
grant select on public.micropages to authenticated;
grant select, insert, update, delete on public.micropages to service_role;
drop policy if exists tenant_read on public.micropages;
create policy tenant_read on public.micropages for select to authenticated using (public.haven_access(tenant_id));

-- Writes only go through these functions, each gated on edit rights.
create or replace function public.haven_save_micropage(target uuid, content jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.haven_access(target, true) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  insert into public.micropages(tenant_id, draft) values (target, content)
  on conflict (tenant_id) do update set draft = excluded.draft, updated_at = now();
end $$;

-- Put one type online. The other one is left untouched and can come back later.
create or replace function public.haven_set_site_type(target uuid, kind text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.haven_access(target, true) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if kind is null or kind not in ('website', 'micropage') then
    raise exception 'Invalid site type' using errcode = '22023';
  end if;
  if kind = 'micropage' and not exists (select 1 from public.micropages m where m.tenant_id = target and m.published is not null) then
    raise exception 'Micropage never published' using errcode = '22023';
  end if;
  insert into public.sites(tenant_id, slug, enabled, site_type)
    values (target, 'site-' || replace(target::text, '-', ''), true, kind)
    on conflict (tenant_id) do update set site_type = excluded.site_type;
  insert into public.audit_events(tenant_id, actor, action, target) values (target, auth.uid(), 'site.type', kind);
end $$;

create or replace function public.haven_publish_micropage(target uuid, model text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_version int; v_minimum public.haven_plan; v_plan public.haven_plan;
begin
  if auth.uid() is null or not public.haven_access(target, true) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  select t.plan into v_plan from public.tenants t where t.id = target and t.active;
  select v.version, v.minimum_plan into v_version, v_minimum
  from public.template_versions v join public.templates t on t.id = v.template_id
  where v.template_id = model and t.kind = 'micropage' and v.status = 'published'
  order by v.version desc limit 1;
  if v_version is null or v_plan is null or v_plan < v_minimum then
    raise exception 'Model unavailable' using errcode = '42501';
  end if;
  update public.micropages m
  set published = m.draft, template_id = model, template_version = v_version, published_at = now()
  where m.tenant_id = target and m.draft <> '{}'::jsonb;
  if not found then raise exception 'Nothing to publish' using errcode = '22023'; end if;
  perform public.haven_set_site_type(target, 'micropage');
end $$;

revoke all on function public.haven_save_micropage(uuid, jsonb), public.haven_set_site_type(uuid, text), public.haven_publish_micropage(uuid, text) from public, anon;
grant execute on function public.haven_save_micropage(uuid, jsonb), public.haven_set_site_type(uuid, text), public.haven_publish_micropage(uuid, text) to authenticated;

-- --- Public projections --------------------------------------------------
-- Same signature and columns as before. For a listing in 'area' mode the exact
-- address is replaced, so no public site (nor a direct API call) can reveal it.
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

-- Listings for the micropage, newest first. `address` is null in 'area' mode and
-- the coordinates are then those of the area.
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

-- The published micropage, or null when the full website is the one online.
create or replace function public.haven_public_micropage(target uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('renderer', v.renderer, 'content', m.published)
  from public.tenants t
  join public.sites s on s.tenant_id = t.id
  join public.micropages m on m.tenant_id = t.id
  join public.template_versions v on (v.template_id, v.version) = (m.template_id, m.template_version)
  where t.id = target and t.active and not s.suspended and s.site_type = 'micropage' and m.published is not null
    and coalesce((t.website->>'enabled')::boolean, true)
$$;

-- Currency and country the owner declared, to display prices and surfaces.
create or replace function public.haven_public_locale(target uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('currency', coalesce(ap.currency, ''), 'country', coalesce(ap.country, ''))
  from public.tenants t
  join public.tenant_members m on m.tenant_id = t.id and m.role = 'owner'
  join auth.users u on u.id = m.user_id
  left join public.agent_profiles ap on ap.user_id = m.user_id
  where t.id = target and t.active
  order by u.created_at limit 1
$$;

revoke all on function public.haven_public_micropage_listings(uuid), public.haven_public_micropage(uuid), public.haven_public_locale(uuid) from public;
grant execute on function public.haven_public_micropage_listings(uuid), public.haven_public_micropage(uuid), public.haven_public_locale(uuid) to anon, authenticated, service_role;

-- --- Micropage forms ------------------------------------------------------
create table if not exists public.public_form_hits (
  tenant_id uuid not null references public.tenants on delete cascade,
  visitor text not null,
  created_at timestamptz not null default now()
);
create index if not exists public_form_hits_lookup on public.public_form_hits(tenant_id, visitor, created_at);
alter table public.public_form_hits enable row level security;
revoke all on public.public_form_hits from anon, authenticated;

-- Wraps haven_public_contact, which stays the single place that finds or creates
-- the lead (source 'Vitrine'), records the inquiry and creates the task. Only the
-- server may call it, so the visitor fingerprint cannot be forged.
create or replace function public.haven_public_request(
  target uuid, visitor text, contact_name text, contact_email text, message text,
  contact_phone text default '', property text default null, kind text default 'Contact', extra jsonb default '{}'::jsonb
) returns text language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(contact_email, '')));
  v_known boolean;
  v_lead uuid;
  v_label text;
begin
  perform pg_advisory_xact_lock(hashtext(target::text || coalesce(visitor, '')));
  delete from public.public_form_hits h where h.created_at < now() - interval '1 day';
  if (select count(*) from public.public_form_hits h
      where h.tenant_id = target and h.visitor = haven_public_request.visitor and h.created_at > now() - interval '1 hour') >= 5 then
    return 'limited';
  end if;

  select exists(select 1 from public.leads l where l.tenant_id = target and l.email = v_email) into v_known;
  perform public.haven_public_contact(target, contact_name, contact_email, message, contact_phone, property, kind);
  insert into public.public_form_hits(tenant_id, visitor) values (target, coalesce(haven_public_request.visitor, ''));

  select l.id into v_lead from public.leads l where l.tenant_id = target and l.email = v_email;
  update public.inquiries i set details = coalesce(extra, '{}'::jsonb)
    where i.tenant_id = target and i.lead_id = v_lead and i.created_at = now();

  v_label := 'Demande du site · ' || coalesce(nullif(extra->>'reason', ''), kind);
  update public.leads l set details =
    (case when v_known then l.details else l.details || jsonb_build_object('created_at', to_jsonb(now())) end)
    || jsonb_build_object('history',
      (case when jsonb_typeof(l.details->'history') = 'array' then l.details->'history' else '[]'::jsonb end)
      || jsonb_build_array(jsonb_build_object('text', v_label, 'at', to_jsonb(now()))))
    where l.tenant_id = target and l.id = v_lead;
  return 'ok';
end $$;
revoke all on function public.haven_public_request(uuid, text, text, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.haven_public_request(uuid, text, text, text, text, text, text, text, jsonb) to service_role;
grant execute on function public.haven_access(uuid, boolean) to service_role;

commit;
