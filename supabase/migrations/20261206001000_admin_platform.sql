begin;

-- =====================================================================
-- Admin platform data layer.
--
-- Connects the previously localStorage-only Platform Admin dashboard to
-- Supabase. Additive and idempotent: safe to re-run, and it does not alter
-- the existing agent CRM schema or its RLS.
--
-- Reads of these admin tables are limited by RLS to active platform members.
-- Writes carry NO grant to authenticated: every create/update/delete goes
-- through the server (service-role client) after application-level role
-- checks, mirroring the Storage pattern already used in this project.
-- =====================================================================

-- --- tenants: commercial / account fields the admin dashboard shows -----
alter table public.tenants
  add column if not exists email text not null default '',
  add column if not exists company text not null default '',
  add column if not exists city text not null default '',
  add column if not exists status text not null default 'Actif',
  add column if not exists subscription text not null default 'Actif',
  add column if not exists renewal date,
  add column if not exists created_at timestamptz not null default now();

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'tenants_status_check') then
    alter table public.tenants add constraint tenants_status_check
      check (status in ('Actif','Essai','Suspendu','Résilié'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'tenants_subscription_check') then
    alter table public.tenants add constraint tenants_subscription_check
      check (subscription in ('Actif','Essai','Impayé','Annulé'));
  end if;
end $$;

-- --- platform_members: display name + status for admin accounts ---------
alter table public.platform_members
  add column if not exists name text not null default '',
  add column if not exists status text not null default 'Actif',
  add column if not exists created_at timestamptz not null default now();

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'platform_members_status_check') then
    alter table public.platform_members add constraint platform_members_status_check
      check (status in ('Actif','Suspendu'));
  end if;
end $$;

-- --- commercial offers --------------------------------------------------
create table if not exists public.plans (
  name text primary key,
  price numeric not null default 0 check (price >= 0),
  description text not null default '',
  sort int not null default 0
);

-- --- billing ------------------------------------------------------------
create table if not exists public.invoices (
  id text primary key,
  tenant_id uuid references public.tenants on delete cascade,
  amount numeric not null default 0 check (amount >= 0),
  status text not null default 'En attente' check (status in ('En attente','Payée','Impayé','Annulée')),
  issued_at date not null default current_date,
  due date
);

-- --- support ------------------------------------------------------------
create table if not exists public.support_tickets (
  id text primary key,
  tenant_id uuid references public.tenants on delete set null,
  subject text not null,
  priority text not null default 'Normale' check (priority in ('Basse','Normale','Haute','Urgente')),
  status text not null default 'Ouvert' check (status in ('Ouvert','En cours','Résolu')),
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- --- integrations -------------------------------------------------------
create table if not exists public.integrations (
  name text primary key,
  status text not null default 'Désactivé' check (status in ('Désactivé','Activé','En attente')),
  notes text not null default ''
);

-- --- platform settings (single row, id is always true) ------------------
create table if not exists public.platform_settings (
  id boolean primary key default true check (id),
  name text not null default 'Haven',
  support_email text not null default 'support@haven.example',
  currency text not null default 'USD',
  trial_days int not null default 14 check (trial_days between 1 and 90),
  registration boolean not null default true,
  notes text not null default ''
);

-- =====================================================================
-- Role helpers. is_haven_admin() (superadmin-only) already exists and is
-- unchanged. These add the broader "any active platform member" check and
-- the caller's role, both used by RLS below and by the server authz layer.
-- =====================================================================
create or replace function public.is_platform_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.platform_members
    where user_id = auth.uid() and status = 'Actif'
  )
$$;

create or replace function public.haven_platform_role()
returns text language sql stable security definer set search_path = '' as $$
  select role from public.platform_members
  where user_id = auth.uid() and status = 'Actif'
$$;

revoke all on function public.is_platform_member(), public.haven_platform_role() from public;
grant execute on function public.is_platform_member(), public.haven_platform_role() to authenticated;

-- =====================================================================
-- RLS for the new admin tables: readable only by active platform members;
-- no write grant (writes happen server-side with the service-role client).
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['plans','invoices','support_tickets','integrations','platform_settings']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists platform_read on public.%I', t);
    execute format('create policy platform_read on public.%I for select to authenticated using (public.is_platform_member())', t);
  end loop;
end $$;

-- Let any active platform member read every audit event (admin journal),
-- in addition to the existing tenant-scoped read policy.
drop policy if exists platform_audit_read on public.audit_events;
create policy platform_audit_read on public.audit_events
  for select to authenticated using (public.is_platform_member());

-- Let any active platform member read the admin account directory.
drop policy if exists platform_directory_read on public.platform_members;
create policy platform_directory_read on public.platform_members
  for select to authenticated using (public.is_platform_member());

-- =====================================================================
-- Reference-data seed (idempotent). Account rows (tenants, admin members,
-- invoices, tickets) are seeded by scripts/seed-admin.mjs so they can be
-- linked to Auth users and re-run safely.
-- =====================================================================
insert into public.plans(name, price, description, sort) values
  ('Standard', 29, 'CRM et site avec sous-domaine Haven', 1),
  ('Premium', 59, 'CRM, site et domaines personnels', 2),
  ('Team', 99, 'Offre historique avec droits Premium', 3)
on conflict (name) do nothing;

insert into public.integrations(name, status, notes) values
  ('Stripe', 'Désactivé', 'Configuration non connectée'),
  ('Vercel / DNS', 'Désactivé', 'Configuration non connectée'),
  ('Supabase', 'Désactivé', 'Configuration non connectée'),
  ('Zillow', 'Désactivé', 'Configuration non connectée'),
  ('Realtor.com', 'Désactivé', 'Configuration non connectée'),
  ('Zapier', 'Désactivé', 'Configuration non connectée'),
  ('Resend', 'Désactivé', 'Configuration non connectée'),
  ('OpenAI', 'Désactivé', 'Configuration non connectée')
on conflict (name) do nothing;

insert into public.platform_settings(id) values (true)
on conflict (id) do nothing;

-- =====================================================================
-- Grants for the service-role (secret) key used by the server admin bridge.
-- RLS is bypassed by that role, but table GRANTs still apply, and this
-- project previously used the secret key only for Storage, so these tables
-- were never granted to it. The admin API reads and writes them server-side
-- after application-level role checks.
-- =====================================================================
grant select, insert, update, delete on
  public.plans,
  public.invoices,
  public.support_tickets,
  public.integrations,
  public.platform_settings,
  public.tenants,
  public.platform_members,
  public.tenant_members,
  public.sites,
  public.domains,
  public.templates,
  public.template_versions,
  public.site_revisions,
  public.properties,
  public.leads,
  public.inquiries,
  public.tasks,
  public.appointments,
  public.agent_profiles,
  public.audit_events
to service_role;

grant usage, select on all sequences in schema public to service_role;

commit;
