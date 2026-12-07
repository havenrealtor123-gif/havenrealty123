begin;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  new_tenant_id uuid;
  tenant_name text;
begin
  -- Admin provisioning creates its own tenant after Auth user creation.
  -- Platform administrators do not receive an agent CRM implicitly.
  if new.raw_app_meta_data->>'haven_skip_auto_tenant' = 'true'
    or new.raw_user_meta_data->>'haven_skip_auto_tenant' = 'true' then
    return new;
  end if;

  tenant_name := coalesce(nullif(btrim(split_part(new.email, '@', 1)), ''), 'Mon agence');
  insert into public.tenants (name) values (tenant_name) returning id into new_tenant_id;
  insert into public.tenant_members (tenant_id, user_id, role)
    values (new_tenant_id, new.id, 'owner');
  return new;
end $$;

commit;
