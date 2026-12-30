-- Crushers & Quarries Module (الكسّارات والمحاجر)
-- Adds crusher_party_id link on truck_statement_rows, crusher_statements & crusher_statement_rows tables,
-- seeds standard crusher materials, and updates admin DB RPCs (keeping safeupdate WHERE clauses).

-- 1. Seed standard crusher materials
insert into public.materials (name, unit) values
  ('سن 1', 'م3'),
  ('سن 1.5', 'م3'),
  ('سن 3', 'م3'),
  ('سن مخلوط', 'م3'),
  ('طبقة مخلوط', 'م3'),
  ('بودرة', 'م3'),
  ('بودرة سمسمية', 'م3')
on conflict (name) do nothing;

-- 2. Optional crusher/quarry link on truck_statement_rows
alter table public.truck_statement_rows
  add column if not exists crusher_party_id bigint references public.parties(id) on delete set null;

create index if not exists truck_statement_rows_crusher_party_id_idx
  on public.truck_statement_rows (crusher_party_id);

-- 3. Crusher / Quarry statements table
create table if not exists public.crusher_statements (
  id bigint generated always as identity primary key,
  party_id bigint not null references public.parties(id) on delete restrict,
  period_from date not null,
  period_to date not null,
  previous_balance numeric(14,2) not null default 0,
  payment_amount numeric(14,2) not null default 0 check (payment_amount >= 0),
  material_prices jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open', 'settled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists crusher_statements_party_period_idx
  on public.crusher_statements (party_id, period_from desc, period_to desc);

drop trigger if exists trg_crusher_statements_updated_at on public.crusher_statements;
create trigger trg_crusher_statements_updated_at
  before update on public.crusher_statements
  for each row execute function private.set_updated_at();

-- 4. Crusher / Quarry statement receipt rows
create table if not exists public.crusher_statement_rows (
  id bigint generated always as identity primary key,
  statement_id bigint not null references public.crusher_statements(id) on delete cascade,
  sort_order integer not null default 0,
  serial_no text,
  receipt_date date not null,
  receipt_no text,
  account_name text,
  truck_id bigint references public.trucks(id) on delete set null,
  tractor_plate text not null,
  trailer_plate text,
  cubic numeric(12,3) not null default 0 check (cubic >= 0),
  material_name text not null
);

create index if not exists crusher_statement_rows_stmt_sort_idx
  on public.crusher_statement_rows (statement_id, sort_order);

create index if not exists crusher_statement_rows_truck_id_idx
  on public.crusher_statement_rows (truck_id);

-- 5. Least-privilege grants & RLS
revoke all on public.crusher_statements, public.crusher_statement_rows from anon;

grant select, insert, update, delete on
  public.crusher_statements,
  public.crusher_statement_rows
to authenticated;

grant usage, select on all sequences in schema public to authenticated;

alter table public.crusher_statements enable row level security;
alter table public.crusher_statement_rows enable row level security;

drop policy if exists crusher_statements_select on public.crusher_statements;
create policy crusher_statements_select on public.crusher_statements
  for select to authenticated using ((select private.is_active_member()));

drop policy if exists crusher_statements_insert on public.crusher_statements;
create policy crusher_statements_insert on public.crusher_statements
  for insert to authenticated with check ((select private.can_write_data()));

drop policy if exists crusher_statements_update on public.crusher_statements;
create policy crusher_statements_update on public.crusher_statements
  for update to authenticated using ((select private.can_write_data())) with check ((select private.can_write_data()));

drop policy if exists crusher_statements_delete on public.crusher_statements;
create policy crusher_statements_delete on public.crusher_statements
  for delete to authenticated using ((select private.can_write_data()));

drop policy if exists crusher_statement_rows_select on public.crusher_statement_rows;
create policy crusher_statement_rows_select on public.crusher_statement_rows
  for select to authenticated using ((select private.is_active_member()));

drop policy if exists crusher_statement_rows_insert on public.crusher_statement_rows;
create policy crusher_statement_rows_insert on public.crusher_statement_rows
  for insert to authenticated with check ((select private.can_write_data()));

drop policy if exists crusher_statement_rows_update on public.crusher_statement_rows;
create policy crusher_statement_rows_update on public.crusher_statement_rows
  for update to authenticated using ((select private.can_write_data())) with check ((select private.can_write_data()));

drop policy if exists crusher_statement_rows_delete on public.crusher_statement_rows;
create policy crusher_statement_rows_delete on public.crusher_statement_rows
  for delete to authenticated using ((select private.can_write_data()));

-- 6. Update admin DB stats RPC (now includes all 12 tables)
create or replace function public.admin_db_stats()
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_tables jsonb;
begin
  select pg_catalog.jsonb_build_array(
    pg_catalog.jsonb_build_object(
      'name', 'trips',
      'rowCount', (select pg_catalog.count(*) from public.trips),
      'sizeBytes', pg_catalog.pg_total_relation_size('public.trips'::regclass)
    ),
    pg_catalog.jsonb_build_object(
      'name', 'truck_statements',
      'rowCount', (select pg_catalog.count(*) from public.truck_statements),
      'sizeBytes', pg_catalog.pg_total_relation_size('public.truck_statements'::regclass)
    ),
    pg_catalog.jsonb_build_object(
      'name', 'truck_statement_rows',
      'rowCount', (select pg_catalog.count(*) from public.truck_statement_rows),
      'sizeBytes', pg_catalog.pg_total_relation_size('public.truck_statement_rows'::regclass)
    ),
    pg_catalog.jsonb_build_object(
      'name', 'truck_statement_custodies',
      'rowCount', (select pg_catalog.count(*) from public.truck_statement_custodies),
      'sizeBytes', pg_catalog.pg_total_relation_size('public.truck_statement_custodies'::regclass)
    ),
    pg_catalog.jsonb_build_object(
      'name', 'crusher_statements',
      'rowCount', (select pg_catalog.count(*) from public.crusher_statements),
      'sizeBytes', pg_catalog.pg_total_relation_size('public.crusher_statements'::regclass)
    ),
    pg_catalog.jsonb_build_object(
      'name', 'crusher_statement_rows',
      'rowCount', (select pg_catalog.count(*) from public.crusher_statement_rows),
      'sizeBytes', pg_catalog.pg_total_relation_size('public.crusher_statement_rows'::regclass)
    ),
    pg_catalog.jsonb_build_object(
      'name', 'payments',
      'rowCount', (select pg_catalog.count(*) from public.payments),
      'sizeBytes', pg_catalog.pg_total_relation_size('public.payments'::regclass)
    ),
    pg_catalog.jsonb_build_object(
      'name', 'parties',
      'rowCount', (select pg_catalog.count(*) from public.parties),
      'sizeBytes', pg_catalog.pg_total_relation_size('public.parties'::regclass)
    ),
    pg_catalog.jsonb_build_object(
      'name', 'trucks',
      'rowCount', (select pg_catalog.count(*) from public.trucks),
      'sizeBytes', pg_catalog.pg_total_relation_size('public.trucks'::regclass)
    ),
    pg_catalog.jsonb_build_object(
      'name', 'materials',
      'rowCount', (select pg_catalog.count(*) from public.materials),
      'sizeBytes', pg_catalog.pg_total_relation_size('public.materials'::regclass)
    ),
    pg_catalog.jsonb_build_object(
      'name', 'profiles',
      'rowCount', (select pg_catalog.count(*) from public.profiles),
      'sizeBytes', pg_catalog.pg_total_relation_size('public.profiles'::regclass)
    ),
    pg_catalog.jsonb_build_object(
      'name', 'company_settings',
      'rowCount', (select pg_catalog.count(*) from public.company_settings),
      'sizeBytes', pg_catalog.pg_total_relation_size('public.company_settings'::regclass)
    )
  ) into v_tables;

  return pg_catalog.jsonb_build_object(
    'serverVersion', pg_catalog.current_setting('server_version'),
    'databaseSizeBytes', pg_catalog.pg_database_size(pg_catalog.current_database()),
    'checkedAt', pg_catalog.now(),
    'tables', v_tables
  );
end;
$$;

-- 7. Update admin restore RPC (backwards-compatible + safeupdate WHERE clauses)
create or replace function public.admin_restore_backup(payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_parties bigint := 0;
  v_materials bigint := 0;
  v_trucks bigint := 0;
  v_trips bigint := 0;
  v_payments bigint := 0;
  v_statements bigint := 0;
  v_stmt_rows bigint := 0;
  v_stmt_custodies bigint := 0;
  v_crusher_statements bigint := 0;
  v_crusher_rows bigint := 0;
  v_max_id bigint;
  v_max_no bigint;
begin
  if payload is null or pg_catalog.jsonb_typeof(payload) <> 'object' then
    raise exception 'Invalid backup payload: expected JSON object';
  end if;

  delete from public.crusher_statement_rows where id >= 0;
  delete from public.crusher_statements where id >= 0;
  delete from public.truck_statement_custodies where id >= 0;
  delete from public.truck_statement_rows where id >= 0;
  delete from public.truck_statements where id >= 0;
  delete from public.trips where id >= 0;
  delete from public.payments where id >= 0;
  delete from public.trucks where id >= 0;
  delete from public.materials where id >= 0;
  delete from public.parties where id >= 0;

  if pg_catalog.jsonb_typeof(coalesce(payload->'parties', '[]'::jsonb)) <> 'array' then
    raise exception 'Invalid backup payload: parties must be an array';
  end if;
  insert into public.parties (id, name, type, phone, notes, opening_balance, created_at, updated_at)
  overriding system value
  select
    (r->>'id')::bigint,
    r->>'name',
    r->>'type',
    nullif(r->>'phone', ''),
    nullif(r->>'notes', ''),
    coalesce((r->>'opening_balance')::numeric, 0),
    coalesce((r->>'created_at')::timestamptz, pg_catalog.now()),
    coalesce((r->>'updated_at')::timestamptz, pg_catalog.now())
  from pg_catalog.jsonb_array_elements(coalesce(payload->'parties', '[]'::jsonb)) as r;
  get diagnostics v_parties = row_count;

  if pg_catalog.jsonb_typeof(coalesce(payload->'materials', '[]'::jsonb)) <> 'array' then
    raise exception 'Invalid backup payload: materials must be an array';
  end if;
  insert into public.materials (id, name, unit, created_at)
  overriding system value
  select
    (r->>'id')::bigint,
    r->>'name',
    coalesce(nullif(r->>'unit', ''), 'م3'),
    coalesce((r->>'created_at')::timestamptz, pg_catalog.now())
  from pg_catalog.jsonb_array_elements(coalesce(payload->'materials', '[]'::jsonb)) as r;
  get diagnostics v_materials = row_count;

  if pg_catalog.jsonb_typeof(coalesce(payload->'trucks', '[]'::jsonb)) <> 'array' then
    raise exception 'Invalid backup payload: trucks must be an array';
  end if;
  insert into public.trucks (id, tractor_plate, trailer_plate, driver_name, capacity_m3, owner_party_id, created_at, updated_at)
  overriding system value
  select
    (r->>'id')::bigint,
    r->>'tractor_plate',
    nullif(r->>'trailer_plate', ''),
    nullif(r->>'driver_name', ''),
    coalesce((r->>'capacity_m3')::numeric, 0),
    nullif(r->>'owner_party_id', '')::bigint,
    coalesce((r->>'created_at')::timestamptz, pg_catalog.now()),
    coalesce((r->>'updated_at')::timestamptz, pg_catalog.now())
  from pg_catalog.jsonb_array_elements(coalesce(payload->'trucks', '[]'::jsonb)) as r;
  get diagnostics v_trucks = row_count;

  if pg_catalog.jsonb_typeof(coalesce(payload->'trips', '[]'::jsonb)) <> 'array' then
    raise exception 'Invalid backup payload: trips must be an array';
  end if;
  insert into public.trips (
    id, trip_date, customer_id, supplier_id, truck_id, material_id,
    location, voucher_no, cubic, discount_cubic, sale_price, purchase_price,
    notes, created_at, updated_at
  )
  overriding system value
  select
    (r->>'id')::bigint,
    (r->>'trip_date')::date,
    (r->>'customer_id')::bigint,
    nullif(r->>'supplier_id', '')::bigint,
    nullif(r->>'truck_id', '')::bigint,
    (r->>'material_id')::bigint,
    r->>'location',
    r->>'voucher_no',
    coalesce((r->>'cubic')::numeric, 0),
    coalesce((r->>'discount_cubic')::numeric, 0),
    coalesce((r->>'sale_price')::numeric, 0),
    coalesce((r->>'purchase_price')::numeric, 0),
    nullif(r->>'notes', ''),
    coalesce((r->>'created_at')::timestamptz, pg_catalog.now()),
    coalesce((r->>'updated_at')::timestamptz, pg_catalog.now())
  from pg_catalog.jsonb_array_elements(coalesce(payload->'trips', '[]'::jsonb)) as r;
  get diagnostics v_trips = row_count;

  if pg_catalog.jsonb_typeof(coalesce(payload->'payments', '[]'::jsonb)) <> 'array' then
    raise exception 'Invalid backup payload: payments must be an array';
  end if;
  insert into public.payments (id, payment_date, party_id, amount, kind, method, notes, created_at)
  overriding system value
  select
    (r->>'id')::bigint,
    (r->>'payment_date')::date,
    (r->>'party_id')::bigint,
    (r->>'amount')::numeric,
    r->>'kind',
    coalesce(nullif(r->>'method', ''), 'نقدي'),
    nullif(r->>'notes', ''),
    coalesce((r->>'created_at')::timestamptz, pg_catalog.now())
  from pg_catalog.jsonb_array_elements(coalesce(payload->'payments', '[]'::jsonb)) as r;
  get diagnostics v_payments = row_count;

  if pg_catalog.jsonb_typeof(coalesce(payload->'truck_statements', '[]'::jsonb)) <> 'array' then
    raise exception 'Invalid backup payload: truck_statements must be an array';
  end if;
  insert into public.truck_statements (
    id, statement_no, party_id, issue_date, period_from, period_to,
    previous_balance, custody_deduction, payment_on_account, status,
    notes, created_at, updated_at
  )
  overriding system value
  select
    (r->>'id')::bigint,
    (r->>'statement_no')::integer,
    (r->>'party_id')::bigint,
    (r->>'issue_date')::date,
    (r->>'period_from')::date,
    (r->>'period_to')::date,
    coalesce((r->>'previous_balance')::numeric, 0),
    coalesce((r->>'custody_deduction')::numeric, 0),
    coalesce((r->>'payment_on_account')::numeric, 0),
    coalesce(nullif(r->>'status', ''), 'open'),
    nullif(r->>'notes', ''),
    coalesce((r->>'created_at')::timestamptz, pg_catalog.now()),
    coalesce((r->>'updated_at')::timestamptz, pg_catalog.now())
  from pg_catalog.jsonb_array_elements(coalesce(payload->'truck_statements', '[]'::jsonb)) as r;
  get diagnostics v_statements = row_count;

  if pg_catalog.jsonb_typeof(coalesce(payload->'truck_statement_rows', '[]'::jsonb)) <> 'array' then
    raise exception 'Invalid backup payload: truck_statement_rows must be an array';
  end if;
  insert into public.truck_statement_rows (
    id, statement_id, sort_order, truck_id, tractor_plate, trailer_plate,
    trips_count, cubic, discount, unit_price, material_name, location, crusher_party_id
  )
  overriding system value
  select
    (r->>'id')::bigint,
    (r->>'statement_id')::bigint,
    coalesce((r->>'sort_order')::integer, 0),
    nullif(r->>'truck_id', '')::bigint,
    r->>'tractor_plate',
    nullif(r->>'trailer_plate', ''),
    coalesce((r->>'trips_count')::integer, 1),
    coalesce((r->>'cubic')::numeric, 0),
    coalesce((r->>'discount')::numeric, 0),
    coalesce((r->>'unit_price')::numeric, 0),
    r->>'material_name',
    r->>'location',
    nullif(r->>'crusher_party_id', '')::bigint
  from pg_catalog.jsonb_array_elements(coalesce(payload->'truck_statement_rows', '[]'::jsonb)) as r;
  get diagnostics v_stmt_rows = row_count;

  if pg_catalog.jsonb_typeof(coalesce(payload->'truck_statement_custodies', '[]'::jsonb)) <> 'array' then
    raise exception 'Invalid backup payload: truck_statement_custodies must be an array';
  end if;
  insert into public.truck_statement_custodies (id, statement_id, custody_date, amount, notes)
  overriding system value
  select
    (r->>'id')::bigint,
    (r->>'statement_id')::bigint,
    (r->>'custody_date')::date,
    coalesce((r->>'amount')::numeric, 0),
    nullif(r->>'notes', '')
  from pg_catalog.jsonb_array_elements(coalesce(payload->'truck_statement_custodies', '[]'::jsonb)) as r;
  get diagnostics v_stmt_custodies = row_count;

  if payload ? 'crusher_statements' then
    if pg_catalog.jsonb_typeof(coalesce(payload->'crusher_statements', '[]'::jsonb)) <> 'array' then
      raise exception 'Invalid backup payload: crusher_statements must be an array';
    end if;
    insert into public.crusher_statements (
      id, party_id, period_from, period_to, previous_balance, payment_amount,
      material_prices, status, notes, created_at, updated_at
    )
    overriding system value
    select
      (r->>'id')::bigint,
      (r->>'party_id')::bigint,
      (r->>'period_from')::date,
      (r->>'period_to')::date,
      coalesce((r->>'previous_balance')::numeric, 0),
      coalesce((r->>'payment_amount')::numeric, 0),
      coalesce(r->'material_prices', '{}'::jsonb),
      coalesce(nullif(r->>'status', ''), 'open'),
      nullif(r->>'notes', ''),
      coalesce((r->>'created_at')::timestamptz, pg_catalog.now()),
      coalesce((r->>'updated_at')::timestamptz, pg_catalog.now())
    from pg_catalog.jsonb_array_elements(coalesce(payload->'crusher_statements', '[]'::jsonb)) as r;
    get diagnostics v_crusher_statements = row_count;
  end if;

  if payload ? 'crusher_statement_rows' then
    if pg_catalog.jsonb_typeof(coalesce(payload->'crusher_statement_rows', '[]'::jsonb)) <> 'array' then
      raise exception 'Invalid backup payload: crusher_statement_rows must be an array';
    end if;
    insert into public.crusher_statement_rows (
      id, statement_id, sort_order, serial_no, receipt_date, receipt_no,
      account_name, truck_id, tractor_plate, trailer_plate, cubic, material_name
    )
    overriding system value
    select
      (r->>'id')::bigint,
      (r->>'statement_id')::bigint,
      coalesce((r->>'sort_order')::integer, 0),
      nullif(r->>'serial_no', ''),
      (r->>'receipt_date')::date,
      nullif(r->>'receipt_no', ''),
      nullif(r->>'account_name', ''),
      nullif(r->>'truck_id', '')::bigint,
      r->>'tractor_plate',
      nullif(r->>'trailer_plate', ''),
      coalesce((r->>'cubic')::numeric, 0),
      r->>'material_name'
    from pg_catalog.jsonb_array_elements(coalesce(payload->'crusher_statement_rows', '[]'::jsonb)) as r;
    get diagnostics v_crusher_rows = row_count;
  end if;

  -- Reset all 11 sequences safely
  select pg_catalog.max(id) into v_max_id from public.parties;
  if v_max_id is not null then perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.parties', 'id'), v_max_id, true);
  else perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.parties', 'id'), 1, false); end if;

  select pg_catalog.max(id) into v_max_id from public.materials;
  if v_max_id is not null then perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.materials', 'id'), v_max_id, true);
  else perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.materials', 'id'), 1, false); end if;

  select pg_catalog.max(id) into v_max_id from public.trucks;
  if v_max_id is not null then perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.trucks', 'id'), v_max_id, true);
  else perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.trucks', 'id'), 1, false); end if;

  select pg_catalog.max(id) into v_max_id from public.trips;
  if v_max_id is not null then perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.trips', 'id'), v_max_id, true);
  else perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.trips', 'id'), 1, false); end if;

  select pg_catalog.max(id) into v_max_id from public.payments;
  if v_max_id is not null then perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.payments', 'id'), v_max_id, true);
  else perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.payments', 'id'), 1, false); end if;

  select pg_catalog.max(id) into v_max_id from public.truck_statements;
  if v_max_id is not null then perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.truck_statements', 'id'), v_max_id, true);
  else perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.truck_statements', 'id'), 1, false); end if;

  select pg_catalog.max(statement_no) into v_max_no from public.truck_statements;
  if v_max_no is not null then perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.truck_statements', 'statement_no'), greatest(v_max_no, 1866), true);
  else perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.truck_statements', 'statement_no'), 1867, false); end if;

  select pg_catalog.max(id) into v_max_id from public.truck_statement_rows;
  if v_max_id is not null then perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.truck_statement_rows', 'id'), v_max_id, true);
  else perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.truck_statement_rows', 'id'), 1, false); end if;

  select pg_catalog.max(id) into v_max_id from public.truck_statement_custodies;
  if v_max_id is not null then perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.truck_statement_custodies', 'id'), v_max_id, true);
  else perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.truck_statement_custodies', 'id'), 1, false); end if;

  select pg_catalog.max(id) into v_max_id from public.crusher_statements;
  if v_max_id is not null then perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.crusher_statements', 'id'), v_max_id, true);
  else perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.crusher_statements', 'id'), 1, false); end if;

  select pg_catalog.max(id) into v_max_id from public.crusher_statement_rows;
  if v_max_id is not null then perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.crusher_statement_rows', 'id'), v_max_id, true);
  else perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.crusher_statement_rows', 'id'), 1, false); end if;

  return pg_catalog.jsonb_build_object(
    'parties', v_parties,
    'materials', v_materials,
    'trucks', v_trucks,
    'trips', v_trips,
    'payments', v_payments,
    'truck_statements', v_statements,
    'truck_statement_rows', v_stmt_rows,
    'truck_statement_custodies', v_stmt_custodies,
    'crusher_statements', v_crusher_statements,
    'crusher_statement_rows', v_crusher_rows
  );
end;
$$;

-- 8. Update admin cleanup RPC (clears crusher statements in 'transactions' scope)
create or replace function public.admin_cleanup_data(scope text, reset_opening_balances boolean default false)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_trips bigint := 0;
  v_payments bigint := 0;
  v_statements bigint := 0;
  v_stmt_rows bigint := 0;
  v_stmt_custodies bigint := 0;
  v_crusher_statements bigint := 0;
  v_crusher_rows bigint := 0;
  v_parties_reset bigint := 0;
begin
  if scope not in ('trips', 'payments', 'truck_statements', 'transactions') then
    raise exception 'Invalid cleanup scope: %', scope;
  end if;

  if scope in ('trips', 'transactions') then
    delete from public.trips where id >= 0;
    get diagnostics v_trips = row_count;
    perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.trips', 'id'), 1, false);
  end if;

  if scope in ('payments', 'transactions') then
    delete from public.payments where id >= 0;
    get diagnostics v_payments = row_count;
    perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.payments', 'id'), 1, false);
  end if;

  if scope in ('truck_statements', 'transactions') then
    delete from public.truck_statement_custodies where id >= 0;
    get diagnostics v_stmt_custodies = row_count;
    delete from public.truck_statement_rows where id >= 0;
    get diagnostics v_stmt_rows = row_count;
    delete from public.truck_statements where id >= 0;
    get diagnostics v_statements = row_count;

    perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.truck_statement_custodies', 'id'), 1, false);
    perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.truck_statement_rows', 'id'), 1, false);
    perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.truck_statements', 'id'), 1, false);
    perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.truck_statements', 'statement_no'), 1867, false);
  end if;

  if scope = 'transactions' then
    delete from public.crusher_statement_rows where id >= 0;
    get diagnostics v_crusher_rows = row_count;
    delete from public.crusher_statements where id >= 0;
    get diagnostics v_crusher_statements = row_count;
    perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.crusher_statement_rows', 'id'), 1, false);
    perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.crusher_statements', 'id'), 1, false);
  end if;

  if scope = 'transactions' and coalesce(reset_opening_balances, false) then
    update public.parties set opening_balance = 0 where opening_balance <> 0;
    get diagnostics v_parties_reset = row_count;
  end if;

  return pg_catalog.jsonb_build_object(
    'scope', scope,
    'deleted', pg_catalog.jsonb_build_object(
      'trips', v_trips,
      'payments', v_payments,
      'truck_statements', v_statements,
      'truck_statement_rows', v_stmt_rows,
      'truck_statement_custodies', v_stmt_custodies,
      'crusher_statements', v_crusher_statements,
      'crusher_statement_rows', v_crusher_rows
    ),
    'openingBalancesReset', v_parties_reset
  );
end;
$$;

revoke all on function public.admin_db_stats() from public, anon, authenticated;
grant execute on function public.admin_db_stats() to service_role;

revoke all on function public.admin_restore_backup(jsonb) from public, anon, authenticated;
grant execute on function public.admin_restore_backup(jsonb) to service_role;

revoke all on function public.admin_cleanup_data(text, boolean) from public, anon, authenticated;
grant execute on function public.admin_cleanup_data(text, boolean) to service_role;
