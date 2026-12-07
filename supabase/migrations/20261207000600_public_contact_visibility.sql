begin;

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
  if not exists (
    select 1 from public.tenants t
    join public.sites s on s.tenant_id = t.id
    where t.id = target and t.active and not s.suspended
      and coalesce((t.website->>'enabled')::boolean, true)
      and coalesce((t.website->>'contact')::boolean, true)
  ) then
    raise exception 'Site contact unavailable' using errcode = '42501';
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

commit;
