begin;

-- Collaborator management. Direct writes to tenant_members are blocked by RLS
-- (no insert/update/delete grant or policy), so these run as SECURITY DEFINER,
-- each gated to an owner of the target tenant. Roles added this way are limited
-- to editor/viewer, and owners are protected from demotion/removal here.

create or replace function public.haven_is_owner(target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.tenant_members m
    join public.tenants t on t.id = m.tenant_id
    where m.tenant_id = target and m.user_id = auth.uid() and t.active and m.role = 'owner'
  )
$$;

-- List the members of a tenant the caller belongs to, with their email.
create or replace function public.haven_members(target uuid)
returns table(user_id uuid, email text, role public.haven_role)
language sql stable security definer set search_path = '' as $$
  select m.user_id, u.email::text, m.role
  from public.tenant_members m
  join auth.users u on u.id = m.user_id
  where m.tenant_id = target and public.haven_access(target)
  order by (m.role <> 'owner'), u.email
$$;

-- Add an existing Haven user (by email) to a tenant as editor/viewer. Owner only.
create or replace function public.haven_add_member(target uuid, invitee_email text, member_role public.haven_role)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  if not public.haven_is_owner(target) then
    raise exception 'Réservé au propriétaire de l''espace.' using errcode = '42501';
  end if;
  if member_role not in ('editor', 'viewer') then
    raise exception 'Rôle invalide.' using errcode = '22023';
  end if;
  select id into uid from auth.users where lower(email) = lower(btrim(invitee_email));
  if uid is null then
    raise exception 'Aucun utilisateur Haven avec cet email.' using errcode = 'P0002';
  end if;
  insert into public.tenant_members(tenant_id, user_id, role)
  values (target, uid, member_role)
  on conflict (tenant_id, user_id) do update set role = excluded.role;
end $$;

-- Change a member's role (editor/viewer). Owner only; owners are left untouched.
create or replace function public.haven_set_member_role(target uuid, member uuid, member_role public.haven_role)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.haven_is_owner(target) then
    raise exception 'Réservé au propriétaire de l''espace.' using errcode = '42501';
  end if;
  if member_role not in ('editor', 'viewer') then
    raise exception 'Rôle invalide.' using errcode = '22023';
  end if;
  update public.tenant_members
  set role = member_role
  where tenant_id = target and user_id = member and role <> 'owner';
end $$;

-- Remove a member. Owner only; owners cannot be removed here.
create or replace function public.haven_remove_member(target uuid, member uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.haven_is_owner(target) then
    raise exception 'Réservé au propriétaire de l''espace.' using errcode = '42501';
  end if;
  delete from public.tenant_members
  where tenant_id = target and user_id = member and role <> 'owner';
end $$;

revoke all on function
  public.haven_is_owner(uuid),
  public.haven_members(uuid),
  public.haven_add_member(uuid, text, public.haven_role),
  public.haven_set_member_role(uuid, uuid, public.haven_role),
  public.haven_remove_member(uuid, uuid)
from public;

grant execute on function
  public.haven_is_owner(uuid),
  public.haven_members(uuid),
  public.haven_add_member(uuid, text, public.haven_role),
  public.haven_set_member_role(uuid, uuid, public.haven_role),
  public.haven_remove_member(uuid, uuid)
to authenticated;

commit;
