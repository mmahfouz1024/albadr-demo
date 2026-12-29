-- Al-Badr Supply & Transport Accounting System
-- Initial schema, indexes, helper functions, explicit grants, and RLS policies

create schema if not exists private;

-- Updated-at trigger helper
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- 1. Company settings
create table if not exists public.company_settings (
  id bigint generated always as identity primary key,
  name text not null,
  owner text not null,
  phones text not null,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. User profiles (authorization source of truth)
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  role text not null default 'accountant' check (role in ('admin', 'accountant', 'viewer')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists profiles_is_active_idx on public.profiles (is_active);

-- Private authorization helpers (must run after public.profiles exists)
create or replace function private.is_active_member()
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
  );
$$;

create or replace function private.is_admin()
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
      and p.role = 'admin'
  );
$$;

revoke execute on function private.is_active_member() from public, anon;
grant execute on function private.is_active_member() to authenticated;

revoke execute on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

-- 3. Parties (customers, suppliers, truck owners)
create table if not exists public.parties (
  id bigint generated always as identity primary key,
  name text not null,
  type text not null check (type in ('customer', 'supplier', 'truck_owner')),
  phone text,
  notes text,
  opening_balance numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists parties_type_name_idx on public.parties (type, name);

-- 4. Materials
create table if not exists public.materials (
  id bigint generated always as identity primary key,
  name text not null unique,
  unit text not null default 'م3',
  created_at timestamptz not null default now()
);

-- 5. Trucks (tractor / trailer + fixed capacity)
create table if not exists public.trucks (
  id bigint generated always as identity primary key,
  tractor_plate text not null,
  trailer_plate text,
  driver_name text,
  capacity_m3 numeric(12,3) not null check (capacity_m3 >= 0),
  owner_party_id bigint references public.parties(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists trucks_owner_party_id_idx on public.trucks (owner_party_id);

-- 6. Detailed trips / vouchers (Form #2 & Form #3)
create table if not exists public.trips (
  id bigint generated always as identity primary key,
  trip_date date not null,
  customer_id bigint not null references public.parties(id) on delete restrict,
  supplier_id bigint references public.parties(id) on delete set null,
  truck_id bigint references public.trucks(id) on delete set null,
  material_id bigint not null references public.materials(id) on delete restrict,
  location text not null,
  voucher_no text not null,
  cubic numeric(12,3) not null check (cubic >= 0),
  discount_cubic numeric(12,3) not null default 0 check (discount_cubic >= 0),
  sale_price numeric(14,2) not null default 0 check (sale_price >= 0),
  purchase_price numeric(14,2) not null default 0 check (purchase_price >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists trips_customer_date_idx on public.trips (customer_id, trip_date);
create index if not exists trips_supplier_date_idx on public.trips (supplier_id, trip_date);
create index if not exists trips_truck_id_idx on public.trips (truck_id);
create index if not exists trips_material_id_idx on public.trips (material_id);
create index if not exists trips_trip_date_desc_idx on public.trips (trip_date desc);
create index if not exists trips_voucher_no_idx on public.trips (voucher_no);

-- 7. Payments, custodies, and discounts
create table if not exists public.payments (
  id bigint generated always as identity primary key,
  payment_date date not null,
  party_id bigint not null references public.parties(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  kind text not null check (kind in ('payment', 'custody', 'discount')),
  method text not null default 'نقدي' check (method in ('نقدي', 'تحويل', 'شيك')),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists payments_party_date_idx on public.payments (party_id, payment_date);
create index if not exists payments_payment_date_desc_idx on public.payments (payment_date desc);

-- 8. Truck owner statements (Form #1 - Al-Badr blue printed form)
create table if not exists public.truck_statements (
  id bigint generated always as identity primary key,
  statement_no integer generated by default as identity unique,
  party_id bigint not null references public.parties(id) on delete restrict,
  issue_date date not null default current_date,
  period_from date not null,
  period_to date not null,
  previous_balance numeric(14,2) not null default 0,
  payment_on_account numeric(14,2) not null default 0,
  status text not null default 'open' check (status in ('open', 'settled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter sequence public.truck_statements_statement_no_seq restart with 1867;

create index if not exists truck_statements_party_issue_idx on public.truck_statements (party_id, issue_date desc);
create index if not exists truck_statements_statement_no_idx on public.truck_statements (statement_no);

-- 9. Truck owner statement dynamic rows
create table if not exists public.truck_statement_rows (
  id bigint generated always as identity primary key,
  statement_id bigint not null references public.truck_statements(id) on delete cascade,
  sort_order integer not null default 0,
  truck_id bigint references public.trucks(id) on delete set null,
  tractor_plate text not null,
  trailer_plate text,
  trips_count integer not null default 1 check (trips_count >= 0),
  cubic numeric(12,3) not null default 0 check (cubic >= 0),
  discount numeric(12,3) not null default 0 check (discount >= 0),
  unit_price numeric(14,2) not null default 0 check (unit_price >= 0),
  material_name text not null,
  location text not null
);

create index if not exists truck_statement_rows_stmt_sort_idx on public.truck_statement_rows (statement_id, sort_order);
create index if not exists truck_statement_rows_truck_id_idx on public.truck_statement_rows (truck_id);

-- 10. Truck owner statement custody rows
create table if not exists public.truck_statement_custodies (
  id bigint generated always as identity primary key,
  statement_id bigint not null references public.truck_statements(id) on delete cascade,
  custody_date date not null,
  amount numeric(14,2) not null check (amount >= 0),
  notes text
);

create index if not exists truck_statement_custodies_stmt_date_idx on public.truck_statement_custodies (statement_id, custody_date);

-- Updated-at triggers
drop trigger if exists trg_company_settings_updated_at on public.company_settings;
create trigger trg_company_settings_updated_at
  before update on public.company_settings
  for each row execute function private.set_updated_at();

drop trigger if exists trg_parties_updated_at on public.parties;
create trigger trg_parties_updated_at
  before update on public.parties
  for each row execute function private.set_updated_at();

drop trigger if exists trg_trucks_updated_at on public.trucks;
create trigger trg_trucks_updated_at
  before update on public.trucks
  for each row execute function private.set_updated_at();

drop trigger if exists trg_trips_updated_at on public.trips;
create trigger trg_trips_updated_at
  before update on public.trips
  for each row execute function private.set_updated_at();

drop trigger if exists trg_truck_statements_updated_at on public.truck_statements;
create trigger trg_truck_statements_updated_at
  before update on public.truck_statements
  for each row execute function private.set_updated_at();

-- Explicit least-privilege grants
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

grant select, insert, update, delete on
  public.company_settings,
  public.profiles,
  public.parties,
  public.materials,
  public.trucks,
  public.trips,
  public.payments,
  public.truck_statements,
  public.truck_statement_rows,
  public.truck_statement_custodies
to authenticated;

grant usage, select on all sequences in schema public to authenticated;

-- Enable RLS on every public table
alter table public.company_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.parties enable row level security;
alter table public.materials enable row level security;
alter table public.trucks enable row level security;
alter table public.trips enable row level security;
alter table public.payments enable row level security;
alter table public.truck_statements enable row level security;
alter table public.truck_statement_rows enable row level security;
alter table public.truck_statement_custodies enable row level security;

-- Profiles policies
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles
  for insert to authenticated
  with check ((select private.is_admin()));

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists profiles_delete on public.profiles;
create policy profiles_delete on public.profiles
  for delete to authenticated
  using ((select private.is_admin()));

-- Operational tables policies (active authenticated members only)
do $$
declare
  tbl text;
  tbls text[] := array[
    'company_settings',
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
    execute format('drop policy if exists %I_select on public.%I', tbl, tbl);
    execute format(
      'create policy %I_select on public.%I for select to authenticated using ((select private.is_active_member()))',
      tbl, tbl
    );

    execute format('drop policy if exists %I_insert on public.%I', tbl, tbl);
    execute format(
      'create policy %I_insert on public.%I for insert to authenticated with check ((select private.is_active_member()))',
      tbl, tbl
    );

    execute format('drop policy if exists %I_update on public.%I', tbl, tbl);
    execute format(
      'create policy %I_update on public.%I for update to authenticated using ((select private.is_active_member())) with check ((select private.is_active_member()))',
      tbl, tbl
    );

    execute format('drop policy if exists %I_delete on public.%I', tbl, tbl);
    execute format(
      'create policy %I_delete on public.%I for delete to authenticated using ((select private.is_active_member()))',
      tbl, tbl
    );
  end loop;
end;
$$;
