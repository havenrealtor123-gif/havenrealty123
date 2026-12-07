begin;

insert into storage.buckets (id, name, public, file_size_limit)
values ('haven-template-packages', 'haven-template-packages', false, 20971520),
       ('haven-template-assets', 'haven-template-assets', true, 10485760)
on conflict (id) do nothing;

commit;
