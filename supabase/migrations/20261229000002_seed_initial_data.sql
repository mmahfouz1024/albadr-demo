-- Seed initial real data transcribed from Al-Badr client documents & sample truck-owner statements

-- 1. Company settings
insert into public.company_settings (name, owner, phones, address)
values (
  'شركة البدر للتوريدات',
  'جمعة فرحات السرحاني',
  '01001263271 - 01207460891',
  'الإسكندرية - برج العرب'
);

-- 2. Parties (customers, suppliers, truck owners)
insert into public.parties (name, type, phone, notes, opening_balance) values
  ('مؤسسة أجياد للمقاولات والتوريدات العمومية', 'customer', null, 'مشروع ترعة إبيس', 5113557.50),
  ('شركة النور للمقاولات', 'customer', '01095443210', 'مواقع برج العرب', 0),
  ('م. محمود سالم', 'customer', '01223344556', 'العامرية والكيلو 21', 85000),
  ('شركة الفرسان للنقل والتجارة والمقاولات', 'supplier', '01012028557 - 01070776030', 'توريد طبقة - أبوقير', 0),
  ('مقلع الصفا للزلط والرمل', 'supplier', '01144556677', 'زلطية ورمل ودبش', 40000),
  ('الحاج أحمد حسن (صاحب عجل)', 'truck_owner', '01015566778', 'جرار قلاب - أبوقير وبرج العرب', 15000),
  ('عماد كامل للنقل الثقيل', 'truck_owner', '01288990011', 'نقل خامات ومقاولات', 0);

-- 3. Materials
insert into public.materials (name, unit) values
  ('زلطية', 'م3'),
  ('دبش', 'م3'),
  ('رمل', 'م3'),
  ('نقل تربة رملية (برج العرب)', 'م3'),
  ('طبقة', 'م3');

-- 4. Trucks (7 الفرسان + 3 الصفا + 2 أصحاب عجل)
insert into public.trucks (tractor_plate, trailer_plate, driver_name, capacity_m3, owner_party_id)
values
  ('2945', '5926', 'أحمد حسن', 52, (select id from public.parties where name = 'شركة الفرسان للنقل والتجارة والمقاولات' limit 1)),
  ('1963', '8123', 'محمد سيد', 54.5, (select id from public.parties where name = 'شركة الفرسان للنقل والتجارة والمقاولات' limit 1)),
  ('2542', '3929', 'إبراهيم علي', 64, (select id from public.parties where name = 'شركة الفرسان للنقل والتجارة والمقاولات' limit 1)),
  ('9245', '4689', 'رمضان فتحي', 57, (select id from public.parties where name = 'شركة الفرسان للنقل والتجارة والمقاولات' limit 1)),
  ('1384', '9572', 'خالد عبد الله', 59.75, (select id from public.parties where name = 'شركة الفرسان للنقل والتجارة والمقاولات' limit 1)),
  ('3159', '7968', 'سعيد محمود', 65.75, (select id from public.parties where name = 'شركة الفرسان للنقل والتجارة والمقاولات' limit 1)),
  ('2375', '5976', 'يوسف جمال', 60.25, (select id from public.parties where name = 'شركة الفرسان للنقل والتجارة والمقاولات' limit 1)),
  ('4471', '3310', 'عماد كامل', 40, (select id from public.parties where name = 'مقلع الصفا للزلط والرمل' limit 1)),
  ('7720', '1185', 'مصطفى بدر', 42, (select id from public.parties where name = 'مقلع الصفا للزلط والرمل' limit 1)),
  ('5093', '6624', 'هاني صبري', 38, (select id from public.parties where name = 'مقلع الصفا للزلط والرمل' limit 1)),
  ('8841', '2219', 'سالم إبراهيم', 55, (select id from public.parties where name = 'الحاج أحمد حسن (صاحب عجل)' limit 1)),
  ('6130', '9044', 'عادل فتحي', 58, (select id from public.parties where name = 'عماد كامل للنقل الثقيل' limit 1));

-- 5. Exact 47 الفرسان trips (customer: أجياد, supplier: الفرسان, material: طبقة, location: أبوقير, sale: 300, purchase: 240)
with v(trip_date, tractor_plate, voucher_no, cubic) as (
  values
    -- 2945-5926 (52)
    ('2026-12-04'::date, '2945', '21343', 52::numeric),
    ('2026-12-04'::date, '2945', '21305', 52::numeric),
    ('2026-12-06'::date, '2945', '6751',  52::numeric),
    ('2026-12-09'::date, '2945', '31511', 52::numeric),
    ('2026-12-08'::date, '2945', '21421', 52::numeric),
    ('2026-12-03'::date, '2945', '31568', 52::numeric),
    ('2026-12-03'::date, '2945', '21042', 52::numeric),
    ('2026-12-05'::date, '2945', '21286', 52::numeric),
    ('2026-12-10'::date, '2945', '31258', 52::numeric),
    ('2026-12-10'::date, '2945', '31165', 52::numeric),
    -- 1963-8123 (54.5)
    ('2026-12-15'::date, '1963', '58522', 54.5::numeric),
    ('2026-12-14'::date, '1963', '58286', 54.5::numeric),
    ('2026-12-12'::date, '1963', '58076', 54.5::numeric),
    ('2026-12-11'::date, '1963', '58037', 54.5::numeric),
    ('2026-12-11'::date, '1963', '31298', 54.5::numeric),
    ('2026-12-12'::date, '1963', '58181', 54.5::numeric),
    ('2026-12-15'::date, '1963', '58555', 54.5::numeric),
    ('2026-12-10'::date, '1963', '31260', 54.5::numeric),
    -- 2542-3929 (64)
    ('2026-12-06'::date, '2542', '6735',  64::numeric),
    ('2026-12-07'::date, '2542', '21360', 64::numeric),
    ('2026-12-06'::date, '2542', '21053', 64::numeric),
    ('2026-12-04'::date, '2542', '21322', 64::numeric),
    ('2026-12-05'::date, '2542', '21272', 64::numeric),
    ('2026-12-08'::date, '2542', '21401', 64::numeric),
    -- 9245-4689 (57)
    ('2026-12-09'::date, '9245', '31548', 57::numeric),
    ('2026-12-14'::date, '9245', '58295', 57::numeric),
    ('2026-12-14'::date, '9245', '58263', 57::numeric),
    ('2026-12-17'::date, '9245', '58374', 57::numeric),
    ('2026-12-15'::date, '9245', '58531', 57::numeric),
    ('2026-12-10'::date, '9245', '31256', 57::numeric),
    -- 1384-9572 (59.75)
    ('2026-12-15'::date, '1384', '58557', 59.75::numeric),
    ('2026-12-11'::date, '1384', '58001', 59.75::numeric),
    ('2026-12-12'::date, '1384', '58180', 59.75::numeric),
    ('2026-12-13'::date, '1384', '58214', 59.75::numeric),
    ('2026-12-14'::date, '1384', '58510', 59.75::numeric),
    ('2026-12-10'::date, '1384', '31267', 59.75::numeric),
    -- 3159-7968 (65.75)
    ('2026-12-14'::date, '3159', '58298', 65.75::numeric),
    ('2026-12-13'::date, '3159', '58186', 65.75::numeric),
    ('2026-12-14'::date, '3159', '58262', 65.75::numeric),
    ('2026-12-15'::date, '3159', '58569', 65.75::numeric),
    ('2026-12-17'::date, '3159', '58365', 65.75::numeric),
    ('2026-12-10'::date, '3159', '31176', 65.75::numeric),
    -- 2375-5976 (60.25)
    ('2026-12-11'::date, '2375', '58027', 60.25::numeric),
    ('2026-12-13'::date, '2375', '58191', 60.25::numeric),
    ('2026-12-15'::date, '2375', '58520', 60.25::numeric),
    ('2026-12-16'::date, '2375', '58582', 60.25::numeric),
    ('2026-12-15'::date, '2375', '58553', 60.25::numeric)
)
insert into public.trips (
  trip_date, customer_id, supplier_id, truck_id, material_id,
  location, voucher_no, cubic, discount_cubic, sale_price, purchase_price
)
select
  v.trip_date,
  (select id from public.parties where name = 'مؤسسة أجياد للمقاولات والتوريدات العمومية' limit 1),
  (select id from public.parties where name = 'شركة الفرسان للنقل والتجارة والمقاولات' limit 1),
  (select id from public.trucks where tractor_plate = v.tractor_plate limit 1),
  (select id from public.materials where name = 'طبقة' limit 1),
  'أبوقير',
  v.voucher_no,
  v.cubic,
  0,
  300,
  240
from v;

-- 6. 15 deterministic extra trips in Dec 2026
with x(trip_date, customer_name, tractor_plate, material_name, location, voucher_no, cubic, sale_price, purchase_price) as (
  values
    ('2026-12-02'::date, 'شركة النور للمقاولات', '4471', 'زلطية', 'برج العرب', '7101', 40::numeric, 220::numeric, 170::numeric),
    ('2026-12-03'::date, 'شركة النور للمقاولات', '7720', 'زلطية', 'برج العرب', '7102', 42::numeric, 220::numeric, 170::numeric),
    ('2026-12-05'::date, 'م. محمود سالم',        '5093', 'رمل',   'العامرية',  '7103', 38::numeric, 235::numeric, 180::numeric),
    ('2026-12-07'::date, 'شركة النور للمقاولات', '4471', 'دبش',   'الكيلو 21', '7104', 40::numeric, 340::numeric, 260::numeric),
    ('2026-12-08'::date, 'م. محمود سالم',        '7720', 'رمل',   'العامرية',  '7105', 42::numeric, 235::numeric, 180::numeric),
    ('2026-12-10'::date, 'شركة النور للمقاولات', '5093', 'زلطية', 'برج العرب', '7106', 38::numeric, 220::numeric, 170::numeric),
    ('2026-12-12'::date, 'م. محمود سالم',        '4471', 'دبش',   'الكيلو 21', '7107', 40::numeric, 340::numeric, 260::numeric),
    ('2026-12-14'::date, 'شركة النور للمقاولات', '7720', 'دبش',   'برج العرب', '7108', 42::numeric, 340::numeric, 260::numeric),
    ('2026-12-16'::date, 'م. محمود سالم',        '5093', 'زلطية', 'العامرية',  '7109', 38::numeric, 220::numeric, 170::numeric),
    ('2026-12-18'::date, 'شركة النور للمقاولات', '4471', 'رمل',   'الكيلو 21', '7110', 40::numeric, 235::numeric, 180::numeric),
    ('2026-12-19'::date, 'م. محمود سالم',        '7720', 'دبش',   'برج العرب', '7111', 42::numeric, 340::numeric, 260::numeric),
    ('2026-12-21'::date, 'شركة النور للمقاولات', '5093', 'زلطية', 'برج العرب', '7112', 38::numeric, 220::numeric, 170::numeric),
    ('2026-12-22'::date, 'م. محمود سالم',        '4471', 'رمل',   'العامرية',  '7113', 40::numeric, 235::numeric, 180::numeric),
    ('2026-12-24'::date, 'شركة النور للمقاولات', '7720', 'دبش',   'الكيلو 21', '7114', 42::numeric, 340::numeric, 260::numeric),
    ('2026-12-26'::date, 'م. محمود سالم',        '5093', 'زلطية', 'العامرية',  '7115', 38::numeric, 220::numeric, 170::numeric)
)
insert into public.trips (
  trip_date, customer_id, supplier_id, truck_id, material_id,
  location, voucher_no, cubic, discount_cubic, sale_price, purchase_price
)
select
  x.trip_date,
  (select id from public.parties where name = x.customer_name limit 1),
  (select id from public.parties where name = 'مقلع الصفا للزلط والرمل' limit 1),
  (select id from public.trucks where tractor_plate = x.tractor_plate limit 1),
  (select id from public.materials where name = x.material_name limit 1),
  x.location,
  x.voucher_no,
  x.cubic,
  0,
  x.sale_price,
  x.purchase_price
from x;

-- 7. Payments, discounts, and 1 sample custody (keep الفرسان and أجياد totals untouched)
insert into public.payments (payment_date, party_id, amount, kind, method, notes) values
  ('2026-12-08', (select id from public.parties where name = 'مؤسسة أجياد للمقاولات والتوريدات العمومية' limit 1), 250000, 'payment', 'تحويل', 'دفعة تحت الحساب'),
  ('2026-12-20', (select id from public.parties where name = 'مؤسسة أجياد للمقاولات والتوريدات العمومية' limit 1), 250000, 'payment', 'شيك',   'شيك بنكي'),
  ('2026-12-27', (select id from public.parties where name = 'مؤسسة أجياد للمقاولات والتوريدات العمومية' limit 1), 200000, 'payment', 'نقدي',  'دفعة نقدية'),
  ('2026-12-18', (select id from public.parties where name = 'شركة النور للمقاولات' limit 1),                        50000,  'payment', 'تحويل', 'دفعة على الحساب'),
  ('2026-12-22', (select id from public.parties where name = 'م. محمود سالم' limit 1),                               30000,  'payment', 'نقدي',  'دفعة تحت الحساب'),
  ('2026-12-22', (select id from public.parties where name = 'م. محمود سالم' limit 1),                               2000,   'discount','نقدي',  'خصم تسوية'),
  ('2026-12-16', (select id from public.parties where name = 'م. محمود سالم' limit 1),                               10000,  'custody', 'نقدي',  'عهدة تشغيل'),
  ('2026-12-12', (select id from public.parties where name = 'شركة الفرسان للنقل والتجارة والمقاولات' limit 1),     200000, 'payment', 'تحويل', 'دفعة للمورد'),
  ('2026-12-24', (select id from public.parties where name = 'شركة الفرسان للنقل والتجارة والمقاولات' limit 1),     150000, 'payment', 'شيك',   'دفعة تحت الحساب'),
  ('2026-12-15', (select id from public.parties where name = 'مقلع الصفا للزلط والرمل' limit 1),                     60000,  'payment', 'تحويل', 'دفعة للمقلع');

-- 8. Sample Truck Owner Statements (Form #1 - dynamic rows + custody table)
with s1 as (
  insert into public.truck_statements (
    party_id, issue_date, period_from, period_to, previous_balance, payment_on_account, status, notes
  )
  values (
    (select id from public.parties where name = 'الحاج أحمد حسن (صاحب عجل)' limit 1),
    '2026-12-28',
    '2026-12-01',
    '2026-12-28',
    15000,
    50000,
    'open',
    'تجميع إيصالات شهر ديسمبر'
  )
  returning id
),
r1 as (
  insert into public.truck_statement_rows (
    statement_id, sort_order, truck_id, tractor_plate, trailer_plate,
    trips_count, cubic, discount, unit_price, material_name, location
  )
  select
    s1.id, x.sort_order,
    (select id from public.trucks where tractor_plate = '8841' limit 1),
    '8841', '2219', x.trips_count, x.cubic, x.discount, x.unit_price, x.material_name, x.location
  from s1, (values
    (1, 5, 55::numeric, 0::numeric, 240::numeric, 'طبقة',  'أبوقير'),
    (2, 4, 55::numeric, 2::numeric, 230::numeric, 'زلطية', 'برج العرب'),
    (3, 3, 55::numeric, 0::numeric, 180::numeric, 'رمل',   'العامرية')
  ) as x(sort_order, trips_count, cubic, discount, unit_price, material_name, location)
)
insert into public.truck_statement_custodies (statement_id, custody_date, amount, notes)
select s1.id, c.custody_date, c.amount, c.notes
from s1, (values
  ('2026-12-06'::date, 12000::numeric, 'عهدة سولار'),
  ('2026-12-15'::date, 8000::numeric,  'عهدة طريق وميزان')
) as c(custody_date, amount, notes);

with s2 as (
  insert into public.truck_statements (
    party_id, issue_date, period_from, period_to, previous_balance, payment_on_account, status, notes
  )
  values (
    (select id from public.parties where name = 'عماد كامل للنقل الثقيل' limit 1),
    '2026-12-27',
    '2026-12-01',
    '2026-12-27',
    0,
    40000,
    'open',
    'إيصالات توريد دبش وطبقة'
  )
  returning id
),
r2 as (
  insert into public.truck_statement_rows (
    statement_id, sort_order, truck_id, tractor_plate, trailer_plate,
    trips_count, cubic, discount, unit_price, material_name, location
  )
  select
    s2.id, x.sort_order,
    (select id from public.trucks where tractor_plate = '6130' limit 1),
    '6130', '9044', x.trips_count, x.cubic, x.discount, x.unit_price, x.material_name, x.location
  from s2, (values
    (1, 6, 58::numeric, 0::numeric, 260::numeric, 'دبش',  'الكيلو 21'),
    (2, 2, 58::numeric, 0::numeric, 240::numeric, 'طبقة', 'أبوقير')
  ) as x(sort_order, trips_count, cubic, discount, unit_price, material_name, location)
)
insert into public.truck_statement_custodies (statement_id, custody_date, amount, notes)
select s2.id, '2026-12-10'::date, 10000::numeric, 'عهدة مصاريف نقل'
from s2;
