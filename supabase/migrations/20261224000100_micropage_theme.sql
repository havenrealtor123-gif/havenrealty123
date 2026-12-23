-- "Palette du site": saves the colours and the font of a micropage, in the draft
-- and, when there is one, in the published version. Texts still being drafted
-- stay unpublished. Additive only.
create or replace function public.haven_save_micropage_theme(target uuid, theme jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.haven_access(target, true) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if theme is null or jsonb_typeof(theme) <> 'object' or pg_column_size(theme) > 1000 then
    raise exception 'Invalid theme' using errcode = '22023';
  end if;
  update public.micropages m
  set draft = m.draft || jsonb_build_object('theme', haven_save_micropage_theme.theme),
      published = case when m.published is null then null else m.published || jsonb_build_object('theme', haven_save_micropage_theme.theme) end,
      updated_at = now()
  where m.tenant_id = target and m.draft <> '{}'::jsonb;
  if not found then raise exception 'Nothing to update' using errcode = '22023'; end if;
end $$;
revoke all on function public.haven_save_micropage_theme(uuid, jsonb) from public, anon;
grant execute on function public.haven_save_micropage_theme(uuid, jsonb) to authenticated;
