begin;

create type public.haven_plan as enum ('Standard', 'Premium', 'Team');
create type public.haven_role as enum ('owner', 'editor', 'viewer');
create type public.haven_version_status as enum ('draft', 'published', 'archived');

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  plan public.haven_plan not null default 'Standard',
  active boolean not null default true
);
create table public.tenant_members (
  tenant_id uuid references public.tenants on delete cascade,
  user_id uuid references auth.users on delete cascade,
  role public.haven_role not null,
  primary key (tenant_id, user_id)
);
create table public.platform_members (
  user_id uuid primary key references auth.users on delete cascade,
  role text not null check (role in ('superadmin','finance','support','technical','analyst'))
);
create table public.templates (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  description text not null
);
create table public.template_versions (
  template_id text references public.templates,
  version int check (version > 0),
  renderer text not null check (renderer in ('prestige','luxury','modern','minimal','corporate')),
  minimum_plan public.haven_plan not null,
  section_order text[] not null default '{}'
    check (section_order <@ array['services','about','figures','listings','areas','process','benefits','reviews','journal']),
  status public.haven_version_status not null default 'draft',
  created_at timestamptz not null default now(),
  primary key(template_id, version)
);
create table public.sites (
  tenant_id uuid primary key references public.tenants on delete cascade,
  slug text not null unique check (char_length(slug) between 3 and 60 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and slug not in ('www','api','admin')),
  enabled boolean not null default false,
  suspended boolean not null default false,
  draft jsonb not null default '{}' check (jsonb_typeof(draft) = 'object'),
  published jsonb not null default '{}' check (jsonb_typeof(published) = 'object'),
  template_id text,
  template_version int,
  foreign key (template_id, template_version) references public.template_versions match full
);
create table public.site_revisions (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references public.sites on delete cascade,
  template_id text not null,
  template_version int not null,
  content jsonb not null,
  created_at timestamptz not null default now(),
  actor uuid references auth.users on delete set null,
  foreign key (template_id, template_version) references public.template_versions
);
create table public.domains (
  hostname text primary key check (hostname = lower(hostname) and length(hostname) <= 253 and hostname ~ '^([a-z0-9]+(-[a-z0-9]+)*\.)+[a-z0-9]+$'),
  tenant_id uuid not null references public.sites on delete cascade,
  verified boolean not null default false,
  is_primary boolean not null default false check (not is_primary or verified)
);
create unique index domains_primary on public.domains(tenant_id) where is_primary;

create table public.properties (
  tenant_id uuid references public.tenants on delete cascade,
  id text,
  address text not null,
  city text not null,
  status text not null check(status in ('Actif','Sous contrat','Brouillon','Vendu','Loué','Archivé')),
  published boolean not null default false check(not published or status in ('Actif','Sous contrat')),
  transaction text not null check(transaction in ('Vente','Location')),
  price numeric not null check(price >= 0),
  public_details jsonb not null default '{}',
  private_details jsonb not null default '{}',
  primary key(tenant_id,id)
);
create table public.leads (
  tenant_id uuid references public.tenants on delete cascade,
  id uuid default gen_random_uuid(),
  name text not null,
  email text not null check(email = lower(btrim(email))),
  phone text not null default '',
  details jsonb not null default '{}',
  primary key(tenant_id,id),
  unique(tenant_id,email)
);
create table public.inquiries (
  tenant_id uuid references public.tenants on delete cascade,
  id uuid default gen_random_uuid(),
  lead_id uuid not null,
  property_id text,
  kind text not null check(kind in ('Contact','Visite','Vente / estimation')),
  message text not null check(length(btrim(message)) between 1 and 2000),
  created_at timestamptz not null default now(),
  primary key(tenant_id,id),
  foreign key(tenant_id,lead_id) references public.leads on delete cascade,
  foreign key(tenant_id,property_id) references public.properties on delete set null(property_id)
);
create table public.tasks (
  tenant_id uuid references public.tenants on delete cascade,
  id uuid default gen_random_uuid(),
  lead_id uuid,
  title text not null,
  due date,
  details jsonb not null default '{}',
  primary key(tenant_id,id),
  foreign key(tenant_id,lead_id) references public.leads on delete set null(lead_id)
);
create table public.appointments (
  tenant_id uuid references public.tenants on delete cascade,
  id uuid default gen_random_uuid(),
  lead_id uuid,
  starts_at timestamptz not null,
  title text not null,
  details jsonb not null default '{}',
  primary key(tenant_id,id),
  foreign key(tenant_id,lead_id) references public.leads on delete set null(lead_id)
);
create table public.audit_events (
  id bigint generated always as identity primary key,
  tenant_id uuid references public.tenants on delete cascade,
  actor uuid references auth.users on delete set null,
  action text not null,
  target text not null,
  created_at timestamptz not null default now()
);

create function public.is_haven_admin() returns boolean language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.platform_members where user_id = auth.uid() and role = 'superadmin') $$;
create function public.haven_access(target uuid, edit boolean default false) returns boolean language sql stable security definer set search_path = ''
as $$ select public.is_haven_admin() or exists (
  select 1 from public.tenant_members m join public.tenants t on t.id=m.tenant_id
  where m.tenant_id=target and m.user_id=auth.uid() and t.active and (not edit or m.role in ('owner', 'editor'))
) $$;
revoke all on function public.is_haven_admin(), public.haven_access(uuid,boolean) from public;
grant execute on function public.is_haven_admin(), public.haven_access(uuid,boolean) to authenticated;

do $$
declare name text;
begin
  foreach name in array array['tenants','tenant_members','platform_members','templates','template_versions','sites','site_revisions','domains','properties','leads','inquiries','tasks','appointments','audit_events']
  loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from anon, authenticated', name);
    execute format('grant select on public.%I to authenticated', name);
  end loop;
  foreach name in array array['properties','leads','inquiries','tasks','appointments']
  loop
    execute format('grant insert, update, delete on public.%I to authenticated', name);
    execute format('create policy tenant_read on public.%I for select to authenticated using (public.haven_access(tenant_id))', name);
    execute format('create policy tenant_write on public.%I for all to authenticated using (public.haven_access(tenant_id,true)) with check (public.haven_access(tenant_id,true))', name);
  end loop;
  foreach name in array array['sites','domains','site_revisions','audit_events','tenant_members']
  loop
    execute format('create policy tenant_read on public.%I for select to authenticated using (public.haven_access(tenant_id))', name);
  end loop;
end $$;

create policy tenant_read on public.tenants for select to authenticated using(public.haven_access(id));
create policy platform_read on public.platform_members for select to authenticated using(public.is_haven_admin() or user_id = auth.uid());
create policy catalog_read on public.templates for select to authenticated using(true);
create policy versions_read on public.template_versions for select to authenticated using(status = 'published' or public.is_haven_admin());
grant update(draft) on public.sites to authenticated;
create policy draft_write on public.sites for update to authenticated using(public.haven_access(tenant_id,true)) with check(public.haven_access(tenant_id,true));

create function public.publish_haven_site(target uuid, model text, revision int, expected_draft jsonb, visibility boolean)
returns bigint language plpgsql security definer set search_path = '' as $$
declare selected public.sites; allowed public.haven_plan; minimum public.haven_plan; entry bigint;
begin
  if auth.uid() is null or not public.haven_access(target,true) then raise exception 'Access denied' using errcode='42501'; end if;
  select plan into allowed from public.tenants where id=target and active for share;
  select * into selected from public.sites where tenant_id=target for update;
  if not found or allowed is null or expected_draft is distinct from selected.draft then
    raise exception 'Site unavailable or draft changed' using errcode='40001';
  end if;
  select minimum_plan into minimum from public.template_versions
  where template_id=model and version=revision and status='published' for share;
  if (minimum is null or allowed < minimum) and
     (selected.template_id is distinct from model or selected.template_version is distinct from revision or model is null) then
    raise exception 'Model unavailable for this plan' using errcode='42501';
  end if;
  update public.sites set published=draft, template_id=model, template_version=revision, enabled=visibility where tenant_id=target;
  insert into public.site_revisions(tenant_id,template_id,template_version,content,actor)
  values(target,model,revision,selected.draft,auth.uid()) returning id into entry;
  insert into public.audit_events(tenant_id,actor,action,target) values(target,auth.uid(),'site.publish',entry::text);
  return entry;
end $$;
revoke all on function public.publish_haven_site(uuid,text,int,jsonb,boolean) from public;
grant execute on function public.publish_haven_site(uuid,text,int,jsonb,boolean) to authenticated;

create function public.haven_public_site(request_slug text, request_host text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('slug',s.slug,'content',s.published,'renderer',v.renderer,'version',v.version,'order',v.section_order,
    'properties',coalesce((
      select jsonb_agg(jsonb_build_object('id',p.id,'address',p.address,'city',p.city,'transaction',p.transaction,'price',p.price,'details',p.public_details) order by p.id)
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
revoke all on function public.haven_public_site(text,text) from public;
grant execute on function public.haven_public_site(text,text) to anon, authenticated;

insert into public.templates(id,name,description) values
 ('prestige','Prestige','Crème et or'),('luxury','Luxury','Immersion nocturne'),('modern','Modern','Recherche en ouverture'),
 ('minimal','Minimal','Éditorial ivoire'),('corporate','Corporate','Agence et services');
insert into public.template_versions(template_id,version,renderer,minimum_plan,section_order,status) values
 ('prestige',1,'prestige','Standard','{}','published'),
 ('luxury',1,'luxury','Premium','{listings,about,reviews}','published'),
 ('modern',1,'modern','Standard','{listings,areas,services}','published'),
 ('minimal',1,'minimal','Standard','{listings,about,journal}','published'),
 ('corporate',1,'corporate','Premium','{services,figures,about}','published');

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('haven-media','haven-media',false,52428800,array['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm']);
create policy haven_media_read on storage.objects for select to authenticated using(
  bucket_id='haven-media' and exists(select 1 from public.tenants t where t.id::text=(storage.foldername(name))[1] and public.haven_access(t.id))
);
create policy haven_media_insert on storage.objects for insert to authenticated with check(
  bucket_id='haven-media' and exists(select 1 from public.tenants t where t.id::text=(storage.foldername(name))[1] and public.haven_access(t.id,true))
);
create policy haven_media_delete on storage.objects for delete to authenticated using(
  bucket_id='haven-media' and exists(select 1 from public.tenants t where t.id::text=(storage.foldername(name))[1] and public.haven_access(t.id,true))
);
commit;
