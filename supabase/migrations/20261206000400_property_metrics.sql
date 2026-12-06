begin;

-- Prototype-parity fields for properties. The prototype (public/assets/js/app.js)
-- gives each property a `type` (Maison / Condo / Townhouse / Appartement) used by
-- the "Tous les types" filter, plus engagement counters `views` and `favorites`
-- shown as table columns. The real schema had none, so the list page could not
-- offer the type filter nor the Vues / Favoris columns. Add them as typed, checked
-- columns. Counters start at 0 (no tracking is wired yet); `type` defaults to the
-- most common value so existing rows stay valid and editable.

alter table public.properties
  add column if not exists type text not null default 'Maison'
    check (type in ('Maison', 'Condo', 'Townhouse', 'Appartement')),
  add column if not exists views integer not null default 0 check (views >= 0),
  add column if not exists favorites integer not null default 0 check (favorites >= 0);

commit;
