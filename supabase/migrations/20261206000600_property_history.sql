begin;

-- Per-property activity journal, matching the prototype's `p.history` used by the
-- property detail "Historique" timeline (public/assets/js/app.js `propDetail()`).
-- A JSONB array of { text, at } entries, appended by the server actions on
-- create / update / status change / publish. Existing rows start empty.

alter table public.properties
  add column if not exists history jsonb not null default '[]'::jsonb;

commit;
