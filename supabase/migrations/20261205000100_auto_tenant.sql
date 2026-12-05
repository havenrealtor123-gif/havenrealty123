begin;

-- Automatically give every new user their own tenant (as owner).
--
-- Direct inserts into tenants / tenant_members are intentionally blocked by RLS
-- (no insert grant or policy), so provisioning runs here in a SECURITY DEFINER
-- trigger, which executes with the function owner's privileges. search_path is
-- emptied, so every object is schema-qualified.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_tenant_id uuid;
  tenant_name text;
begin
  -- Name the workspace after the email's local part, with a safe fallback.
  tenant_name := coalesce(nullif(btrim(split_part(new.email, '@', 1)), ''), 'Mon agence');

  insert into public.tenants (name)
  values (tenant_name)
  returning id into new_tenant_id;

  insert into public.tenant_members (tenant_id, user_id, role)
  values (new_tenant_id, new.id, 'owner');

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

commit;
