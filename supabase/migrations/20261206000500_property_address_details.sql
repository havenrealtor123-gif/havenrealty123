begin;

-- More address / detail fields on properties, to match the prototype's
-- "Ajouter une propriété" form (public/assets/js/app.js `addProperty()`): a
-- region/state, a postal code and a bathroom count. Typed columns like the rest;
-- all optional (empty string / null) so existing rows stay valid. Unlike the
-- US-centric prototype (État default "TX"), these default to empty — the real
-- app is French, so the agent fills them in.

alter table public.properties
  add column if not exists state text not null default '',
  add column if not exists zip text not null default '',
  add column if not exists baths numeric check (baths is null or baths >= 0);

commit;
