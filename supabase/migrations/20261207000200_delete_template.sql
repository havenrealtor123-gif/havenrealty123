begin;

create or replace function public.haven_delete_template(model text, actor_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.role() <> 'service_role' then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if model is null or model = '' then
    raise exception 'Model missing' using errcode = '22023';
  end if;

  -- Keep the checks and deletions in one transaction. These locks prevent a
  -- concurrent site update from attaching the model between check and delete.
  lock table public.tenants, public.sites, public.site_revisions in share row exclusive mode;

  if exists (
    select 1 from public.tenants t
    where coalesce(nullif(t.website->>'templateId', ''), 'prestige') = model
  ) or exists (
    select 1 from public.sites s
    where s.template_id = model or s.draft->>'model' = model or s.published->>'model' = model
  ) or exists (
    select 1 from public.site_revisions r where r.template_id = model
  ) then
    raise exception 'Ce modèle est utilisé par un site ou une révision conservée. Archivez-le plutôt que de le supprimer.'
      using errcode = '23503';
  end if;

  if not exists (select 1 from public.templates where id = model) then
    raise exception 'Modèle introuvable' using errcode = '22023';
  end if;

  delete from public.template_versions where template_id = model;
  delete from public.templates where id = model;
  insert into public.audit_events(actor, action, target)
    values(actor_id, 'template.delete', model);
end $$;

revoke all on function public.haven_delete_template(text, uuid) from public, anon, authenticated;
grant execute on function public.haven_delete_template(text, uuid) to service_role;

commit;
