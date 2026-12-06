begin;

alter table public.agent_profiles
  add column if not exists phone text not null default '',
  add column if not exists company_name text not null default '',
  add column if not exists license text not null default '',
  add column if not exists display_name text not null default '',
  add column if not exists photo_url text not null default '',
  add column if not exists logo_url text not null default '',
  add column if not exists accent text not null default '#3568e8',
  add column if not exists theme text not null default 'light',
  add column if not exists notif_leads boolean not null default true,
  add column if not exists notif_events boolean not null default true,
  add column if not exists notif_tasks boolean not null default true,
  add column if not exists notif_digest boolean not null default false;

commit;
