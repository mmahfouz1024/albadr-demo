-- Add standard quarry materials and source_kind ('crusher' | 'quarry') on crusher_statements

insert into public.materials (name, unit) values
  ('رمل', 'م3'),
  ('تربة زلطية', 'م3'),
  ('كوالينا', 'م3'),
  ('تراب', 'م3'),
  ('حيبة', 'م3')
on conflict (name) do nothing;

alter table public.crusher_statements
  add column if not exists source_kind text not null default 'crusher' check (source_kind in ('crusher', 'quarry'));
