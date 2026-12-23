-- Two more micropage models: Riviera and Mosaïque. Additive only.
alter table public.template_versions drop constraint if exists template_versions_renderer_check;
alter table public.template_versions add constraint template_versions_renderer_check
  check (renderer in ('prestige','luxury','modern','minimal','corporate','essentiel','immersion','carnet','riviera','mosaique'));

-- Inserted as drafts: scripts/publish-micropage-models.mjs publishes them once
-- the code that understands them is deployed.
insert into public.templates(id, name, description, kind) values
  ('micropage-riviera', 'Riviera', 'Bleu cobalt et citron, arches et carreaux méditerranéens.', 'micropage'),
  ('micropage-mosaique', 'Mosaïque', 'Tuiles colorées, nom en très grand et formes géométriques.', 'micropage')
on conflict (id) do nothing;
insert into public.template_versions(template_id, version, renderer, minimum_plan, status) values
  ('micropage-riviera', 1, 'riviera', 'Standard', 'draft'),
  ('micropage-mosaique', 1, 'mosaique', 'Standard', 'draft')
on conflict do nothing;
