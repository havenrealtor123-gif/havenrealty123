begin;

-- Public contact form for the storefront. A visitor on /vitrine/[tenant] sends a
-- message, optionally about a published listing. Visitors are anon and cannot
-- write to leads/inquiries under RLS, so this SECURITY DEFINER function (granted
-- to anon) validates the input, reuses or creates a lead by (tenant, email), and
-- records the inquiry. It accepts only an active tenant and a property that is
-- actually published (same visibility as the storefront), so it cannot be used
-- to probe private data or write to an inactive tenant.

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
begin
  -- Only an active tenant accepts contact.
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

  -- Accept the property reference only if it is actually a published listing of
  -- this tenant (same visibility as the storefront); otherwise ignore it.
  if v_property is not null and not exists (
    select 1 from public.properties p
    where p.tenant_id = target and p.id = v_property and p.published and p.status in ('Actif', 'Sous contrat')
  ) then
    v_property := null;
  end if;

  -- Reuse a lead with the same email, else create one (source = storefront).
  -- An existing lead's name/stage are left untouched; a missing phone is filled.
  insert into public.leads (tenant_id, name, email, phone, source)
  values (target, v_name, v_email, v_phone, 'Vitrine')
  on conflict (tenant_id, email)
    do update set phone = coalesce(nullif(leads.phone, ''), excluded.phone)
  returning id into v_lead;

  insert into public.inquiries (tenant_id, lead_id, property_id, kind, message)
  values (target, v_lead, v_property, v_kind, v_message);

  return true;
end $$;

revoke all on function public.haven_public_contact(uuid, text, text, text, text, text, text) from public;
grant execute on function public.haven_public_contact(uuid, text, text, text, text, text, text) to anon, authenticated;

commit;
