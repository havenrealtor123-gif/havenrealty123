begin;

-- An assignee must belong to the same agency as the lead or task.
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'leads_assignee_member_fk') then
    alter table public.leads
      add constraint leads_assignee_member_fk
      foreign key (tenant_id, assigned_to)
      references public.tenant_members(tenant_id, user_id)
      on delete set null (assigned_to);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'tasks_assignee_member_fk') then
    alter table public.tasks
      add constraint tasks_assignee_member_fk
      foreign key (tenant_id, assigned_to)
      references public.tenant_members(tenant_id, user_id)
      on delete set null (assigned_to);
  end if;
end $$;

commit;
