-- Enforce role-based write permissions on operational tables
-- admin & accountant: full read/write on operational tables
-- viewer: read-only access (SELECT) on operational tables

create or replace function private.can_write_data()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.user_id = (select auth.uid())
      and p.is_active = true
      and p.role in ('admin', 'accountant')
  );
$$;

revoke execute on function private.can_write_data() from public, anon;
grant execute on function private.can_write_data() to authenticated;

do $$
declare
  tbl text;
  tbls text[] := array[
    'parties',
    'materials',
    'trucks',
    'trips',
    'payments',
    'truck_statements',
    'truck_statement_rows',
    'truck_statement_custodies'
  ];
begin
  foreach tbl in array tbls loop
    execute format('drop policy if exists %I_insert on public.%I', tbl, tbl);
    execute format(
      'create policy %I_insert on public.%I for insert to authenticated with check ((select private.can_write_data()))',
      tbl, tbl
    );

    execute format('drop policy if exists %I_update on public.%I', tbl, tbl);
    execute format(
      'create policy %I_update on public.%I for update to authenticated using ((select private.can_write_data())) with check ((select private.can_write_data()))',
      tbl, tbl
    );

    execute format('drop policy if exists %I_delete on public.%I', tbl, tbl);
    execute format(
      'create policy %I_delete on public.%I for delete to authenticated using ((select private.can_write_data()))',
      tbl, tbl
    );
  end loop;
end;
$$;
