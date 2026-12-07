begin;

alter table public.template_versions
  add column if not exists design jsonb not null default '{}'::jsonb
  check (jsonb_typeof(design) = 'object');

commit;
