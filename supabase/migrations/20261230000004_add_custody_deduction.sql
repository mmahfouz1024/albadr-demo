-- Separate current-statement custody deduction from new custody recorded for the next statement
alter table public.truck_statements
  add column if not exists custody_deduction numeric(14,2) not null default 0 check (custody_deduction >= 0);
