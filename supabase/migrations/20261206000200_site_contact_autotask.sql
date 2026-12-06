begin;

-- 1) Public contact now honours the tenant's "autoTask" website option: when on
--    (the default), each storefront enquiry also creates a follow-up task for the
--    lead, so the agent sees it in Tâches. SECURITY DEFINER bypasses RLS to write.
create or replace function public.haven_public_contact(
  target uuid,
  contact_name text,
  contact_email text,
  message text,
  contact_phone text default '',
  property text default null,
  kind text default 'Contact'
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(coalesce(contact_name, ''));
  v_email text := lower(btrim(coalesce(contact_email, '')));
  v_phone text := btrim(coalesce(contact_phone, ''));
  v_message text := btrim(coalesce(message, ''));
  v_kind text := coalesce(kind, 'Contact');
  v_property text := nullif(btrim(coalesce(property, '')), '');
  v_lead uuid;
  v_auto boolean;
begin
  if not exists (select 1 from public.tenants t where t.id = target and t.active) then
    raise exception 'Tenant unavailable' using errcode = '42501';
  end if;

  if v_name = '' then
    raise exception 'Name required' using errcode = '22023';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Invalid email' using errcode = '22023';
  end if;
  if length(v_message) < 1 or length(v_message) > 2000 then
    raise exception 'Invalid message' using errcode = '22023';
  end if;
  if v_kind not in ('Contact', 'Visite', 'Vente / estimation') then
    v_kind := 'Contact';
  end if;

  if v_property is not null and not exists (
    select 1 from public.properties p
    where p.tenant_id = target and p.id = v_property and p.published and p.status in ('Actif', 'Sous contrat')
  ) then
    v_property := null;
  end if;

  insert into public.leads (tenant_id, name, email, phone, source)
  values (target, v_name, v_email, v_phone, 'Vitrine')
  on conflict (tenant_id, email)
    do update set phone = coalesce(nullif(leads.phone, ''), excluded.phone)
  returning id into v_lead;

  insert into public.inquiries (tenant_id, lead_id, property_id, kind, message)
  values (target, v_lead, v_property, v_kind, v_message);

  -- Follow-up task, unless the tenant turned the option off.
  select coalesce((t.website->>'autoTask')::boolean, true) into v_auto
  from public.tenants t where t.id = target;
  if coalesce(v_auto, true) then
    insert into public.tasks (tenant_id, lead_id, title, due)
    values (target, v_lead, 'Relancer ' || v_name || ' — ' || v_kind || ' (site web)', current_date + 2);
  end if;

  return true;
end $$;
revoke all on function public.haven_public_contact(uuid, text, text, text, text, text, text) from public;
grant execute on function public.haven_public_contact(uuid, text, text, text, text, text, text) to anon, authenticated;

-- 2) Storefront identity now also exposes the agent's public contact, each gated
--    by its toggle: the public phone (a free-text field on the site config) and,
--    when "show email" is on, the owner's account email. Both empty strings when
--    their toggle is off, so the storefront simply hides them.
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
