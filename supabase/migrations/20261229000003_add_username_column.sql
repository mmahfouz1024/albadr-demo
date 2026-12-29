-- Add username support to profiles and assign 'admin' to the primary admin account

alter table public.profiles
  add column if not exists username text unique;

update public.profiles
set username = 'admin'
where email = 'm.mahfouz1024@gmail.com';
