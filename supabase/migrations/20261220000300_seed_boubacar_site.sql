begin;

-- Populate the current Boubacar Diallo storefront from the supplied HTML
-- reference. Existing uploaded media and unrelated settings are preserved.
update public.tenants
set website = website || jsonb_build_object(
  'title', $$Boubacar Diallo$$,
  'tagline', $$Votre prochain chapitre commence chez vous.$$,
  'bio', $$Originaire de Guinée, Boubacar Diallo a obtenu un master en histoire avant de s’installer aux États-Unis. Ancien enseignant à l’université en Guinée et membre actif de l’Association de la communauté guinéenne, il accompagne les familles du centre de l’Ohio en anglais, en français et en pulaar. Après avoir vécu à New York, sa famille s’est installée à Pickerington ; son expérience personnelle l’a conduit à aider les autres à trouver leur chez-soi.$$,
  'accent', '#D2AE63',
  'primary', '#0B1628',
  'secondary', '#F5F0E7',
  'font', 'Georgia',
  'seoTitle', $$Boubacar Diallo · Immobilier dans le centre de l’Ohio · RE/MAX Connection$$,
  'seoDescription', $$Boubacar Diallo accompagne vos projets d’achat, de vente et d’investissement dans le centre de l’Ohio, en anglais, en français et en pulaar.$$,
  'publicPhone', $$+1 929 239-8921$$,
  'publicEmail', $$bdiallo@remax.net$$,
  'showPhone', true,
  'showEmail', true,
  'sections', jsonb_build_array('about', 'figures', 'listings', 'areas', 'process', 'reviews', 'journal')
)
where id = '46323c50-f4c1-4153-988e-f4c233b1aae2';

update public.sites
set
  draft = draft || jsonb_build_object(
    'title', $$Boubacar Diallo$$,
    'tagline', $$Votre prochain chapitre commence chez vous.$$,
    'bio', $$Originaire de Guinée, Boubacar Diallo a obtenu un master en histoire avant de s’installer aux États-Unis. Ancien enseignant à l’université en Guinée et membre actif de l’Association de la communauté guinéenne, il accompagne les familles du centre de l’Ohio en anglais, en français et en pulaar.$$,
    'accent', '#D2AE63',
    'primary', '#0B1628',
    'secondary', '#F5F0E7',
    'font', 'Georgia',
    'navigation', $$[{"view":"home","label":"Accueil"},{"view":"about","label":"À propos"},{"view":"properties","label":"Propriétés","children":[{"view":"properties","label":"Toutes les propriétés"},{"view":"properties","label":"Acheter","href":"transaction=Vente"},{"view":"properties","label":"Louer","href":"transaction=Location"}]},{"view":"services","label":"Services"},{"view":"faq","label":"FAQ"},{"view":"contact","label":"Rendez-vous"}]$$::jsonb,
    'content', jsonb_set(coalesce(draft->'content', '{}'::jsonb), ARRAY['home:hero:subtitle'], to_jsonb($$Un accompagnement personnel et multilingue pour acheter, vendre ou investir dans le centre de l’Ohio, en anglais, en français et en pulaar.$$::text), true)
  ),
  published = published || jsonb_build_object(
    'title', $$Boubacar Diallo$$,
    'tagline', $$Votre prochain chapitre commence chez vous.$$,
    'bio', $$Originaire de Guinée, Boubacar Diallo a obtenu un master en histoire avant de s’installer aux États-Unis. Ancien enseignant à l’université en Guinée et membre actif de l’Association de la communauté guinéenne, il accompagne les familles du centre de l’Ohio en anglais, en français et en pulaar.$$,
    'accent', '#D2AE63',
    'primary', '#0B1628',
    'secondary', '#F5F0E7',
    'font', 'Georgia',
    'navigation', $$[{"view":"home","label":"Accueil"},{"view":"about","label":"À propos"},{"view":"properties","label":"Propriétés","children":[{"view":"properties","label":"Toutes les propriétés"},{"view":"properties","label":"Acheter","href":"transaction=Vente"},{"view":"properties","label":"Louer","href":"transaction=Location"}]},{"view":"services","label":"Services"},{"view":"faq","label":"FAQ"},{"view":"contact","label":"Rendez-vous"}]$$::jsonb,
    'content', jsonb_set(coalesce(published->'content', '{}'::jsonb), ARRAY['home:hero:subtitle'], to_jsonb($$Un accompagnement personnel et multilingue pour acheter, vendre ou investir dans le centre de l’Ohio, en anglais, en français et en pulaar.$$::text), true)
  )
where tenant_id = '46323c50-f4c1-4153-988e-f4c233b1aae2';

commit;
