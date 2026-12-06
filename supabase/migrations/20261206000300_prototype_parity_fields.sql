begin;

-- Prototype-parity fields. The prototype (public/assets/js/app.js) models a
-- lead "temperature", a task "priority" and an appointment "type"; the real
-- schema had no equivalent, so the dashboard fell back to pipeline stage and
-- omitted the priority / type badges. Add them as typed, checked columns (like
-- address/status/stage) rather than JSONB, with the same defaults the prototype
-- uses in its create modals, so existing rows get a sensible value.

alter table public.leads
  add column if not exists temperature text not null default 'Tiède'
    check (temperature in ('Chaud', 'Tiède', 'Froid'));

alter table public.tasks
  add column if not exists priority text not null default 'Moyenne'
    check (priority in ('Haute', 'Moyenne', 'Basse'));

alter table public.appointments
  add column if not exists type text not null default 'Visite'
    check (type in ('Visite', 'Appel', 'Réunion'));

commit;
