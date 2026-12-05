-- Assign a lead or a task to a member of the tenant. The column references
-- auth.users (so the value is always a real user) and is set null if that user
-- is deleted. Which users are offered is enforced in the app from
-- haven_members(tenant); RLS still scopes every row to the tenant.

alter table public.leads
  add column if not exists assigned_to uuid references auth.users on delete set null;

alter table public.tasks
  add column if not exists assigned_to uuid references auth.users on delete set null;
