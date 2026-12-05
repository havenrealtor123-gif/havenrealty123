begin;

-- Per-agent professional location / jurisdiction profile. This is personal to
-- each user (not shared across the tenant): an agent sees and edits only their
-- own row. RLS is therefore keyed on auth.uid(), stricter than the tenant-scoped
-- tables, so the assistant can never read another agent's jurisdiction.
create table public.agent_profiles (
  user_id uuid primary key references auth.users on delete cascade,
  country text not null default '',
  region text not null default '',       -- État / région / province
  city text not null default '',
  county text not null default '',        -- comté / département
  activity_zone text not null default '',
  currency text not null default '',      -- ISO 4217 (EUR, USD, GNF…)
  language text not null default 'fr',
  tax_system text not null default '',
  local_rules text not null default '',
  licenses text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.agent_profiles enable row level security;
revoke all on public.agent_profiles from anon, authenticated;
grant select, insert, update on public.agent_profiles to authenticated;

-- Self-only: a user reads and writes exactly their own profile row.
create policy own_profile_read on public.agent_profiles
  for select to authenticated using (user_id = auth.uid());
create policy own_profile_insert on public.agent_profiles
  for insert to authenticated with check (user_id = auth.uid());
create policy own_profile_update on public.agent_profiles
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

commit;
