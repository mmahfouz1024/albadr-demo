-- Admin-only transactional database management RPCs
-- Strictly restricted to service_role (called only via manage-database Edge Function)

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
  v_max_id bigint;
  v_max_no bigint;
begin
  if payload is null or pg_catalog.jsonb_typeof(payload) <> 'object' then
    raise exception 'Invalid backup payload: expected JSON object';
  end if;

  -- Clear operational tables in reverse FK order (preserve profiles, auth.users, company_settings)
  delete from public.truck_statement_custodies;
  delete from public.truck_statement_rows;
  delete from public.truck_statements;
  delete from public.trips;
  delete from public.payments;
  delete from public.trucks;
  delete from public.materials;
  delete from public.parties;

  -- 1. parties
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

  -- 2. materials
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

  -- 3. trucks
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

  -- 4. trips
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

  -- 5. payments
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

  -- 6. truck_statements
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

  -- 7. truck_statement_rows
  if pg_catalog.jsonb_typeof(coalesce(payload->'truck_statement_rows', '[]'::jsonb)) <> 'array' then
    raise exception 'Invalid backup payload: truck_statement_rows must be an array';
  end if;
  insert into public.truck_statement_rows (
    id, statement_id, sort_order, truck_id, tractor_plate, trailer_plate,
    trips_count, cubic, discount, unit_price, material_name, location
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
    r->>'location'
  from pg_catalog.jsonb_array_elements(coalesce(payload->'truck_statement_rows', '[]'::jsonb)) as r;
  get diagnostics v_stmt_rows = row_count;

  -- 8. truck_statement_custodies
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

  -- Reset all 9 sequences safely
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

  return pg_catalog.jsonb_build_object(
    'parties', v_parties,
    'materials', v_materials,
    'trucks', v_trucks,
    'trips', v_trips,
    'payments', v_payments,
    'truck_statements', v_statements,
    'truck_statement_rows', v_stmt_rows,
    'truck_statement_custodies', v_stmt_custodies
  );
end;
$$;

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
  v_parties_reset bigint := 0;
begin
  if scope not in ('trips', 'payments', 'truck_statements', 'transactions') then
    raise exception 'Invalid cleanup scope: %', scope;
  end if;

  if scope in ('trips', 'transactions') then
    delete from public.trips;
    get diagnostics v_trips = row_count;
    perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.trips', 'id'), 1, false);
  end if;

  if scope in ('payments', 'transactions') then
    delete from public.payments;
    get diagnostics v_payments = row_count;
    perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.payments', 'id'), 1, false);
  end if;

  if scope in ('truck_statements', 'transactions') then
    delete from public.truck_statement_custodies;
    get diagnostics v_stmt_custodies = row_count;
    delete from public.truck_statement_rows;
    get diagnostics v_stmt_rows = row_count;
    delete from public.truck_statements;
    get diagnostics v_statements = row_count;

    perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.truck_statement_custodies', 'id'), 1, false);
    perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.truck_statement_rows', 'id'), 1, false);
    perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.truck_statements', 'id'), 1, false);
    perform pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.truck_statements', 'statement_no'), 1867, false);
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
      'truck_statement_custodies', v_stmt_custodies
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
