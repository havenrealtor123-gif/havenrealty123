-- "Nos remises de clés": the albums live in micropages.published->'handovers'.
-- An album that is hidden, or whose people have not agreed, never leaves the
-- database through the public function. Same signature; no data is changed.
create or replace function public.haven_public_micropage(target uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('renderer', v.renderer, 'content',
    case when jsonb_typeof(m.published->'handovers') = 'array' then jsonb_set(m.published, '{handovers}', coalesce((
      select jsonb_agg(album order by rank)
      from jsonb_array_elements(m.published->'handovers') with ordinality as x(album, rank)
      where album->'consent' = 'true'::jsonb and album->'hidden' is distinct from 'true'::jsonb
    ), '[]'::jsonb)) else m.published end)
  from public.tenants t
  join public.sites s on s.tenant_id = t.id
  join public.micropages m on m.tenant_id = t.id
  join public.template_versions v on (v.template_id, v.version) = (m.template_id, m.template_version)
  where t.id = target and t.active and not s.suspended and s.site_type = 'micropage' and m.published is not null
    and coalesce((t.website->>'enabled')::boolean, true)
$$;
