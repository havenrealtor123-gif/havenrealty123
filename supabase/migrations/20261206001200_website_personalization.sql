begin;

-- Advanced storefront personalization. The agent can now set theme colours and
-- font, a logo, hero media (image and/or video), and which home sections show
-- and in what order — all stored inside tenants.website, next to the rest of the
-- site identity. The public meta function exposes them so the server-rendered
-- vitrine can apply them. Media values are haven-media storage object paths
-- (e.g. "<tenant>/site/hero-image.jpg"), signed for the public by the vitrine.
create or replace function public.haven_public_site_meta(target uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when t.active and coalesce((t.website->>'enabled')::boolean, true) then
      jsonb_build_object(
        'name', t.name,
        'title', coalesce(nullif(btrim(t.website->>'title'), ''), t.name),
        'tagline', coalesce(t.website->>'tagline', ''),
        'bio', coalesce(t.website->>'bio', ''),
        'accent', coalesce(nullif(t.website->>'accent', ''), '#3568e8'),
        'layout', coalesce(nullif(t.website->>'layout', ''), 'prestige'),
        'background', coalesce(t.website->>'background', ''),
        'foreground', coalesce(t.website->>'foreground', ''),
        'font', coalesce(t.website->>'font', ''),
        'logo', coalesce(t.website->>'logo', ''),
        'heroImage', coalesce(t.website->>'heroImage', ''),
        'heroVideo', coalesce(t.website->>'heroVideo', ''),
        'sections', coalesce(t.website->'sections', '[]'::jsonb),
        'seoTitle', coalesce(t.website->>'seoTitle', ''),
        'seoDescription', coalesce(t.website->>'seoDescription', ''),
        'contact', coalesce((t.website->>'contact')::boolean, true),
        'visits', coalesce((t.website->>'visits')::boolean, true),
        'sellers', coalesce((t.website->>'sellers')::boolean, true),
        'showPhone', coalesce((t.website->>'showPhone')::boolean, false),
        'showEmail', coalesce((t.website->>'showEmail')::boolean, false),
        'phone', case when coalesce((t.website->>'showPhone')::boolean, false)
          then coalesce(btrim(t.website->>'publicPhone'), '') else '' end,
        'email', case when coalesce((t.website->>'showEmail')::boolean, false)
          then coalesce((
            select u.email from public.tenant_members m
            join auth.users u on u.id = m.user_id
            where m.tenant_id = t.id and m.role = 'owner'
            order by u.created_at limit 1
          ), '') else '' end
      )
    else null
  end
  from public.tenants t where t.id = target
$$;

revoke all on function public.haven_public_site_meta(uuid) from public;
grant execute on function public.haven_public_site_meta(uuid) to anon, authenticated;

commit;
