-- Completion flag: a task can be marked done, an appointment marked as having
-- taken place. Defaults to false; toggling goes through the existing tenant_write
-- RLS policy, so no new grant or function is needed.

alter table public.tasks
  add column if not exists done boolean not null default false;

alter table public.appointments
  add column if not exists done boolean not null default false;
