-- 1. Allow 'warehouse' party type (أصحاب المخازن / المشاون)
alter table public.parties
  drop constraint if exists parties_type_check;

alter table public.parties
  add constraint parties_type_check
  check (type in ('customer', 'supplier', 'truck_owner', 'warehouse'));

-- 2. Seed additional materials & شامل / مشال variants requested by the client
insert into public.materials (name, unit) values
  ('رمل حرش', 'م3'),
  ('رملة مهزوزة', 'م3'),
  ('رملة حمراء', 'م3'),
  ('حيبة', 'م3'),
  ('كولينا ناعمة', 'م3'),
  ('كولينا مدبشة', 'م3'),
  ('تراب', 'م3'),
  ('سن شامل', 'م3'),
  ('سن مشال', 'م3'),
  ('رمل شامل', 'م3'),
  ('رمل مشال', 'م3'),
  ('تراب شامل', 'م3'),
  ('تراب مشال', 'م3'),
  ('حيبة شامل', 'م3'),
  ('حيبة مشال', 'م3'),
  ('كولينا شامل', 'م3'),
  ('كولينا مشال', 'م3'),
  ('تربة زلطية شامل', 'م3'),
  ('تربة زلطية مشال', 'م3'),
  ('طبقة شامل', 'م3'),
  ('طبقة مشال', 'م3')
on conflict (name) do nothing;
