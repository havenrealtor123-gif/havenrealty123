begin;

create or replace function public.haven_active_workspace()
returns uuid language sql stable security definer set search_path = '' as $$
  select m.tenant_id
  from public.tenant_members m
  join public.tenants t on t.id = m.tenant_id
  where m.user_id = auth.uid() and t.active
  order by
    (m.tenant_id::text = nullif(auth.jwt()->'user_metadata'->>'active_tenant', '')) desc,
    (m.role = 'owner') desc,
    m.tenant_id
  limit 1
$$;

create or replace function public.haven_access(target uuid, edit boolean default false)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tenant_members m
    join public.tenants t on t.id = m.tenant_id
    where m.tenant_id = target and m.user_id = auth.uid() and t.active
      and m.tenant_id = public.haven_active_workspace()
      and (not edit or m.role in ('owner', 'editor'))
  )
$$;

create or replace function public.haven_is_owner(target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tenant_members m
    join public.tenants t on t.id = m.tenant_id
    where m.tenant_id = target and m.user_id = auth.uid() and t.active
      and m.role = 'owner' and m.tenant_id = public.haven_active_workspace()
  )
$$;

revoke all on function public.haven_active_workspace() from public, anon;
grant execute on function public.haven_active_workspace() to authenticated;

commit;
