import type { DemoData, Trip } from '../types'

// 47 الفرسان trips transcribed verbatim from client sheet
const FORSAN_RAW: Array<{ truckId: string; capacity: number; items: Array<[number, string]> }> = [
  {
    truckId: 'tr1', // 2945-5926
    capacity: 52,
    items: [
      [4, '21343'],
      [4, '21305'],
      [6, '6751'],
      [9, '31511'],
      [8, '21421'],
      [3, '31568'],
      [3, '21042'],
      [5, '21286'],
      [10, '31258'],
      [10, '31165'],
    ],
  },
  {
    truckId: 'tr2', // 1963-8123
    capacity: 54.5,
    items: [
      [15, '58522'],
      [14, '58286'],
      [12, '58076'],
      [11, '58037'],
      [11, '31298'],
      [12, '58181'],
      [15, '58555'],
      [10, '31260'],
    ],
  },
  {
    truckId: 'tr3', // 2542-3929
    capacity: 64,
    items: [
      [6, '6735'],
      [7, '21360'],
      [6, '21053'],
      [4, '21322'],
      [5, '21272'],
      [8, '21401'],
    ],
  },
  {
    truckId: 'tr4', // 9245-4689
    capacity: 57,
    items: [
      [9, '31548'],
      [14, '58295'],
      [14, '58263'],
      [17, '58374'],
      [15, '58531'],
      [10, '31256'],
    ],
  },
  {
    truckId: 'tr5', // 1384-9572
    capacity: 59.75,
    items: [
      [15, '58557'],
      [11, '58001'],
      [12, '58180'],
      [13, '58214'],
      [14, '58510'],
      [10, '31267'],
    ],
  },
  {
    truckId: 'tr6', // 3159-7968
    capacity: 65.75,
    items: [
      [14, '58298'],
      [13, '58186'],
      [14, '58262'],
      [15, '58569'],
      [17, '58365'],
      [10, '31176'],
    ],
  },
  {
    truckId: 'tr7', // 2375-5976
    capacity: 60.25,
    items: [
      [11, '58027'],
      [13, '58191'],
      [15, '58520'],
      [16, '58582'],
      [15, '58553'],
    ],
  },
]

const FORSAN_TRIPS: Trip[] = []
let seq = 1
for (const group of FORSAN_RAW) {
  for (const [day, voucherNo] of group.items) {
    FORSAN_TRIPS.push({
      id: `tf-${seq++}`,
      date: `2026-12-${String(day).padStart(2, '0')}`,
      customerId: 'c1',
      supplierId: 's1',
      truckId: group.truckId,
      materialId: 'm5',
      location: 'أبوقير',
      voucherNo,
      cubic: group.capacity,
      discount: 0,
      salePrice: 300,
      purchasePrice: 240,
    })
  }
}

// 15 deterministic extra trips in Dec 2026 for c2/c3 using s2 trucks
const EXTRA_TRIPS: Trip[] = [
  { id: 'tx-1', date: '2026-12-02', customerId: 'c2', supplierId: 's2', truckId: 'tr8', materialId: 'm1', location: 'برج العرب', voucherNo: '7101', cubic: 40, discount: 0, salePrice: 220, purchasePrice: 170 },
  { id: 'tx-2', date: '2026-12-03', customerId: 'c2', supplierId: 's2', truckId: 'tr9', materialId: 'm1', location: 'برج العرب', voucherNo: '7102', cubic: 42, discount: 0, salePrice: 220, purchasePrice: 170 },
  { id: 'tx-3', date: '2026-12-05', customerId: 'c3', supplierId: 's2', truckId: 'tr10', materialId: 'm3', location: 'العامرية', voucherNo: '7103', cubic: 38, discount: 0, salePrice: 235, purchasePrice: 180 },
  { id: 'tx-4', date: '2026-12-07', customerId: 'c2', supplierId: 's2', truckId: 'tr8', materialId: 'm2', location: 'الكيلو 21', voucherNo: '7104', cubic: 40, discount: 0, salePrice: 340, purchasePrice: 260 },
  { id: 'tx-5', date: '2026-12-08', customerId: 'c3', supplierId: 's2', truckId: 'tr9', materialId: 'm3', location: 'العامرية', voucherNo: '7105', cubic: 42, discount: 0, salePrice: 235, purchasePrice: 180 },
  { id: 'tx-6', date: '2026-12-10', customerId: 'c2', supplierId: 's2', truckId: 'tr10', materialId: 'm1', location: 'برج العرب', voucherNo: '7106', cubic: 38, discount: 0, salePrice: 220, purchasePrice: 170 },
  { id: 'tx-7', date: '2026-12-12', customerId: 'c3', supplierId: 's2', truckId: 'tr8', materialId: 'm2', location: 'الكيلو 21', voucherNo: '7107', cubic: 40, discount: 0, salePrice: 340, purchasePrice: 260 },
  { id: 'tx-8', date: '2026-12-14', customerId: 'c2', supplierId: 's2', truckId: 'tr9', materialId: 'm2', location: 'برج العرب', voucherNo: '7108', cubic: 42, discount: 0, salePrice: 340, purchasePrice: 260 },
  { id: 'tx-9', date: '2026-12-16', customerId: 'c3', supplierId: 's2', truckId: 'tr10', materialId: 'm1', location: 'العامرية', voucherNo: '7109', cubic: 38, discount: 0, salePrice: 220, purchasePrice: 170 },
  { id: 'tx-10', date: '2026-12-18', customerId: 'c2', supplierId: 's2', truckId: 'tr8', materialId: 'm3', location: 'الكيلو 21', voucherNo: '7110', cubic: 40, discount: 0, salePrice: 235, purchasePrice: 180 },
  { id: 'tx-11', date: '2026-12-19', customerId: 'c3', supplierId: 's2', truckId: 'tr9', materialId: 'm2', location: 'برج العرب', voucherNo: '7111', cubic: 42, discount: 0, salePrice: 340, purchasePrice: 260 },
  { id: 'tx-12', date: '2026-12-21', customerId: 'c2', supplierId: 's2', truckId: 'tr10', materialId: 'm1', location: 'برج العرب', voucherNo: '7112', cubic: 38, discount: 0, salePrice: 220, purchasePrice: 170 },
  { id: 'tx-13', date: '2026-12-22', customerId: 'c3', supplierId: 's2', truckId: 'tr8', materialId: 'm3', location: 'العامرية', voucherNo: '7113', cubic: 40, discount: 0, salePrice: 235, purchasePrice: 180 },
  { id: 'tx-14', date: '2026-12-24', customerId: 'c2', supplierId: 's2', truckId: 'tr9', materialId: 'm2', location: 'الكيلو 21', voucherNo: '7114', cubic: 42, discount: 0, salePrice: 340, purchasePrice: 260 },
  { id: 'tx-15', date: '2026-12-26', customerId: 'c3', supplierId: 's2', truckId: 'tr10', materialId: 'm1', location: 'العامرية', voucherNo: '7115', cubic: 38, discount: 0, salePrice: 220, purchasePrice: 170 },
]

export function createSeedData(): DemoData {
  return {
    company: {
      name: 'شركة البدر للتوريدات',
      owner: 'جمعة فرحات السرحاني',
      phones: '01001263271 - 01207460891',
    },
    parties: [
      {
        id: 'c1',
        name: 'مؤسسة أجياد للمقاولات والتوريدات العمومية',
        type: 'customer',
        notes: 'مشروع ترعة إبيس',
        openingBalance: 5113557.5,
      },
      {
        id: 'c2',
        name: 'شركة النور للمقاولات',
        type: 'customer',
        phone: '01095443210',
        notes: 'مواقع برج العرب',
        openingBalance: 0,
      },
      {
        id: 'c3',
        name: 'م. محمود سالم',
        type: 'customer',
        phone: '01223344556',
        notes: 'العامرية والكيلو 21',
        openingBalance: 85000,
      },
      {
        id: 's1',
        name: 'شركة الفرسان للنقل والتجارة والمقاولات',
        type: 'supplier',
        phone: '01012028557 - 01070776030',
        notes: 'توريد طبقة - أبوقير',
        openingBalance: 0,
      },
      {
        id: 's2',
        name: 'مقلع الصفا للزلط والرمل',
        type: 'supplier',
        phone: '01144556677',
        notes: 'زلطية ورمل ودبش',
        openingBalance: 40000,
      },
    ],
    materials: [
      { id: 'm1', name: 'زلطية', unit: 'م3' },
      { id: 'm2', name: 'دبش', unit: 'م3' },
      { id: 'm3', name: 'رمل', unit: 'م3' },
      { id: 'm4', name: 'نقل تربة رملية (برج العرب)', unit: 'م3' },
      { id: 'm5', name: 'طبقة', unit: 'م3' },
    ],
    trucks: [
      { id: 'tr1', plate: '2945', trailerPlate: '5926', driverName: 'أحمد حسن', capacityM3: 52, supplierId: 's1' },
      { id: 'tr2', plate: '1963', trailerPlate: '8123', driverName: 'محمد سيد', capacityM3: 54.5, supplierId: 's1' },
      { id: 'tr3', plate: '2542', trailerPlate: '3929', driverName: 'إبراهيم علي', capacityM3: 64, supplierId: 's1' },
      { id: 'tr4', plate: '9245', trailerPlate: '4689', driverName: 'رمضان فتحي', capacityM3: 57, supplierId: 's1' },
      { id: 'tr5', plate: '1384', trailerPlate: '9572', driverName: 'خالد عبد الله', capacityM3: 59.75, supplierId: 's1' },
      { id: 'tr6', plate: '3159', trailerPlate: '7968', driverName: 'سعيد محمود', capacityM3: 65.75, supplierId: 's1' },
      { id: 'tr7', plate: '2375', trailerPlate: '5976', driverName: 'يوسف جمال', capacityM3: 60.25, supplierId: 's1' },
      { id: 'tr8', plate: '4471', trailerPlate: '3310', driverName: 'عماد كامل', capacityM3: 40, supplierId: 's2' },
      { id: 'tr9', plate: '7720', trailerPlate: '1185', driverName: 'مصطفى بدر', capacityM3: 42, supplierId: 's2' },
      { id: 'tr10', plate: '5093', trailerPlate: '6624', driverName: 'هاني صبري', capacityM3: 38, supplierId: 's2' },
    ],
    trips: [...FORSAN_TRIPS, ...EXTRA_TRIPS],
    payments: [
      { id: 'pay-1', date: '2026-12-08', partyId: 'c1', amount: 250000, kind: 'payment', method: 'تحويل', notes: 'دفعة تحت الحساب' },
      { id: 'pay-2', date: '2026-12-20', partyId: 'c1', amount: 250000, kind: 'payment', method: 'شيك', notes: 'شيك بنكي' },
      { id: 'pay-3', date: '2026-12-27', partyId: 'c1', amount: 200000, kind: 'payment', method: 'نقدي', notes: 'دفعة نقدية' },
      { id: 'pay-4', date: '2026-12-18', partyId: 'c2', amount: 50000, kind: 'payment', method: 'تحويل', notes: 'دفعة على الحساب' },
      { id: 'pay-5', date: '2026-12-22', partyId: 'c3', amount: 30000, kind: 'payment', method: 'نقدي', notes: 'دفعة تحت الحساب' },
      { id: 'pay-6', date: '2026-12-22', partyId: 'c3', amount: 2000, kind: 'discount', method: 'نقدي', notes: 'خصم تسوية' },
      { id: 'pay-7', date: '2026-12-12', partyId: 's1', amount: 200000, kind: 'payment', method: 'تحويل', notes: 'دفعة للمورد' },
      { id: 'pay-8', date: '2026-12-24', partyId: 's1', amount: 150000, kind: 'payment', method: 'شيك', notes: 'دفعة تحت الحساب' },
      { id: 'pay-9', date: '2026-12-15', partyId: 's2', amount: 60000, kind: 'payment', method: 'تحويل', notes: 'دفعة للمقلع' },
    ],
  }
}
