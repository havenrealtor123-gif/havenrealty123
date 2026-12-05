-- Triage state for inquiries. New inquiries (including those from the public
-- storefront contact form) start as 'Nouvelle'. Agents move them to 'En cours'
-- then 'Traitée'. Updating the column goes through the existing tenant_write
-- RLS policy on inquiries, so no new grant or function is needed.

alter table public.inquiries
  add column if not exists status text not null default 'Nouvelle'
    check (status in ('Nouvelle', 'En cours', 'Traitée'));
