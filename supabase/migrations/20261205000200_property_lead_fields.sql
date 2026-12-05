-- Extra structured fields for properties and leads.
-- Columns (not JSONB) so they are typed, validated and queryable like address/status.

alter table public.properties
  add column if not exists surface numeric check (surface is null or surface >= 0),
  add column if not exists bedrooms integer check (bedrooms is null or bedrooms >= 0),
  add column if not exists description text not null default '';

alter table public.leads
  add column if not exists stage text not null default 'Nouveau'
    check (stage in ('Nouveau','Contacté','Qualifié','Visite','Négociation','Gagné','Perdu')),
  add column if not exists source text not null default '',
  add column if not exists notes text not null default '';
