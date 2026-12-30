-- Make public.company_settings read-only for authenticated users
revoke insert, update, delete on public.company_settings from authenticated;

drop policy if exists company_settings_insert on public.company_settings;
drop policy if exists company_settings_update on public.company_settings;
drop policy if exists company_settings_delete on public.company_settings;
