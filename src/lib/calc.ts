import type {
  AppData,
  CrusherSourceKind,
  CrusherStatement,
  Material,
  Party,
  Payment,
  Trip,
  Truck,
  TruckStatement,
  TruckStatementRow,
} from '../types'
import { formatDate } from './format'

export interface TripTotals {
  net: number
  saleTotal: number
  purchaseTotal: number
  profit: number
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function calcTrip(
  trip: Pick<Trip, 'cubic' | 'discount' | 'salePrice' | 'purchasePrice'>,
): TripTotals {
  const net = round2(Math.max(0, trip.cubic - trip.discount))
  const saleTotal = round2(net * trip.salePrice)
  const purchaseTotal = round2(net * trip.purchasePrice)
  const profit = round2(saleTotal - purchaseTotal)
  return { net, saleTotal, purchaseTotal, profit }
}

export function calcTruckStatementRow(
  row: Pick<TruckStatementRow, 'tripsCount' | 'cubic' | 'discount' | 'unitPrice'>,
): { totalMeters: number; total: number } {
  const totalMeters = round2(Math.max(0, row.tripsCount * row.cubic - row.discount))
  const total = round2(totalMeters * row.unitPrice)
  return { totalMeters, total }
}

export interface TruckStatementSummary {
  totalTrips: number
  totalDiscount: number
  totalMeters: number
  dueTotal: number
  previousBalance: number
  grandTotal: number
  custodyDeduction: number
  custodyTotal: number
  paymentOnAccount: number
  remaining: number
}

export function calcTruckStatementSummary(
  stmt: Pick<
    TruckStatement,
    'rows' | 'custodies' | 'previousBalance' | 'custodyDeduction' | 'paymentOnAccount'
  >,
): TruckStatementSummary {
  let totalTrips = 0
  let totalDiscount = 0
  let totalMeters = 0
  let dueTotal = 0

  for (const r of stmt.rows) {
    const c = calcTruckStatementRow(r)
    totalTrips += Number(r.tripsCount) || 0
    totalDiscount += Number(r.discount) || 0
    totalMeters += c.totalMeters
    dueTotal += c.total
  }

  const custodyTotal = round2(
    stmt.custodies.reduce((s, c) => s + (Number(c.amount) || 0), 0),
  )
  const previousBalance = round2(Number(stmt.previousBalance) || 0)
  const custodyDeduction = round2(Number(stmt.custodyDeduction) || 0)
  const paymentOnAccount = round2(Number(stmt.paymentOnAccount) || 0)
  const roundedDue = round2(dueTotal)
  const grandTotal = round2(roundedDue + previousBalance)
  const remaining = round2(grandTotal - custodyDeduction - paymentOnAccount)

  return {
    totalTrips,
    totalDiscount: round2(totalDiscount),
    totalMeters: round2(totalMeters),
    dueTotal: roundedDue,
    previousBalance,
    grandTotal,
    custodyDeduction,
    custodyTotal,
    paymentOnAccount,
    remaining,
  }
}

export function isCustomerLikeParty(type: Party['type']): boolean {
  return type === 'customer' || type === 'warehouse'
}

export function getPartyTrips(trips: Trip[], party: Party): Trip[] {
  if (isCustomerLikeParty(party.type)) {
    return trips.filter((t) => t.customerId === party.id)
  }
  return trips.filter((t) => t.supplierId === party.id)
}

export function getTripAmountForParty(trip: Trip, partyType: Party['type']): number {
  const c = calcTrip(trip)
  return isCustomerLikeParty(partyType) ? c.saleTotal : c.purchaseTotal
}

export function getTripPriceForParty(trip: Trip, partyType: Party['type']): number {
  return isCustomerLikeParty(partyType) ? trip.salePrice : trip.purchasePrice
}

export function calcPartyBalance(
  party: Party,
  trips: Trip[],
  payments: Payment[],
  truckStatements?: TruckStatement[],
): number {
  if (party.type === 'truck_owner' && truckStatements) {
    const own = truckStatements
      .filter((s) => s.partyId === party.id)
      .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.statementNo - a.statementNo)
    if (own.length > 0) {
      return calcTruckStatementSummary(own[0]).remaining
    }
    return round2(party.openingBalance)
  }

  const partyTrips = getPartyTrips(trips, party)
  const tripsSum = partyTrips.reduce((sum, t) => sum + getTripAmountForParty(t, party.type), 0)
  const paySum = payments
    .filter((p) => p.partyId === party.id)
    .reduce((sum, p) => sum + p.amount, 0)
  return round2(party.openingBalance + tripsSum - paySum)
}

export function balanceBefore(
  party: Party,
  dateIso: string,
  trips: Trip[],
  payments: Payment[],
): number {
  const tripsSum = getPartyTrips(trips, party)
    .filter((t) => t.date < dateIso)
    .reduce((sum, t) => sum + getTripAmountForParty(t, party.type), 0)
  const paySum = payments
    .filter((p) => p.partyId === party.id && p.date < dateIso)
    .reduce((sum, p) => sum + p.amount, 0)
  return round2(party.openingBalance + tripsSum - paySum)
}

export interface StatementSummary {
  dueInPeriod: number
  previousBalance: number
  totalWithPrevious: number
  custodiesTotal: number
  discounts: number
  paymentsTotal: number
  remaining: number
  totalCubic: number
  totalDiscountCubic: number
  totalNetCubic: number
  tripsCount: number
}

export interface StatementData {
  trips: Trip[]
  payments: Payment[]
  summary: StatementSummary
}

export function buildStatementData(
  party: Party,
  from: string,
  to: string,
  allTrips: Trip[],
  allPayments: Payment[],
): StatementData {
  const trips = getPartyTrips(allTrips, party)
    .filter((t) => (!from || t.date >= from) && (!to || t.date <= to))
    .sort((a, b) => a.date.localeCompare(b.date) || a.voucherNo.localeCompare(b.voucherNo))

  const payments = allPayments
    .filter((p) => p.partyId === party.id && (!from || p.date >= from) && (!to || p.date <= to))
    .sort((a, b) => a.date.localeCompare(b.date))

  const dueInPeriod = round2(trips.reduce((s, t) => s + getTripAmountForParty(t, party.type), 0))
  const totalCubic = round2(trips.reduce((s, t) => s + t.cubic, 0))
  const totalDiscountCubic = round2(trips.reduce((s, t) => s + t.discount, 0))
  const totalNetCubic = round2(trips.reduce((s, t) => s + calcTrip(t).net, 0))

  const previousBalance = from
    ? balanceBefore(party, from, allTrips, allPayments)
    : round2(party.openingBalance)
  const totalWithPrevious = round2(previousBalance + dueInPeriod)
  const custodiesTotal = round2(
    payments.filter((p) => p.kind === 'custody').reduce((s, p) => s + p.amount, 0),
  )
  const discounts = round2(
    payments.filter((p) => p.kind === 'discount').reduce((s, p) => s + p.amount, 0),
  )
  const paymentsTotal = round2(
    payments.filter((p) => p.kind === 'payment').reduce((s, p) => s + p.amount, 0),
  )
  const remaining = round2(totalWithPrevious - custodiesTotal - discounts - paymentsTotal)

  return {
    trips,
    payments,
    summary: {
      dueInPeriod,
      previousBalance,
      totalWithPrevious,
      custodiesTotal,
      discounts,
      paymentsTotal,
      remaining,
      totalCubic,
      totalDiscountCubic,
      totalNetCubic,
      tripsCount: trips.length,
    },
  }
}

export interface LedgerRow {
  id: string
  sortDate: string
  dateLabel: string
  qty: number | null
  price: number | null
  description: string
  debit: number
  credit: number
  balance: number
  rowType: 'opening' | 'trip' | 'payment' | 'custody' | 'discount'
}

export function getWeekStartSaturday(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  const dow = dt.getUTCDay()
  const diff = (dow + 1) % 7
  dt.setUTCDate(dt.getUTCDate() - diff)
  const yy = dt.getUTCFullYear()
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(dt.getUTCDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
}

export function buildLedgerRows(
  party: Party,
  statement: StatementData,
  materials: Material[],
  groupWeekly: boolean,
): LedgerRow[] {
  const matMap = new Map(materials.map((m) => [m.id, m.name]))
  const isCustomer = isCustomerLikeParty(party.type)

  interface RawEntry {
    id: string
    sortDate: string
    sortOrder: number
    dateLabel: string
    qty: number | null
    price: number | null
    description: string
    debit: number
    credit: number
    rowType: 'trip' | 'payment' | 'custody' | 'discount'
  }

  const entries: RawEntry[] = []

  if (groupWeekly) {
    const groups = new Map<
      string,
      {
        materialId: string
        price: number
        weekStart: string
        minDate: string
        maxDate: string
        qty: number
        amount: number
        count: number
      }
    >()

    for (const t of statement.trips) {
      const price = getTripPriceForParty(t, party.type)
      const weekStart = getWeekStartSaturday(t.date)
      const key = `${t.materialId}__${price}__${weekStart}`
      const net = calcTrip(t).net
      const amount = getTripAmountForParty(t, party.type)
      const existing = groups.get(key)
      if (existing) {
        existing.qty = round2(existing.qty + net)
        existing.amount = round2(existing.amount + amount)
        existing.count += 1
        if (t.date < existing.minDate) existing.minDate = t.date
        if (t.date > existing.maxDate) existing.maxDate = t.date
      } else {
        groups.set(key, {
          materialId: t.materialId,
          price,
          weekStart,
          minDate: t.date,
          maxDate: t.date,
          qty: net,
          amount,
          count: 1,
        })
      }
    }

    groups.forEach((g, key) => {
      const matName = matMap.get(g.materialId) ?? 'خامة'
      const dateLabel =
        g.minDate === g.maxDate
          ? formatDate(g.minDate)
          : `من ${formatDate(g.minDate)} حتى ${formatDate(g.maxDate)}`
      entries.push({
        id: `grp-${key}`,
        sortDate: g.maxDate,
        sortOrder: 1,
        dateLabel,
        qty: g.qty,
        price: g.price,
        description: `إثبات توريد ${matName}`,
        debit: isCustomer ? g.amount : 0,
        credit: isCustomer ? 0 : g.amount,
        rowType: 'trip',
      })
    })
  } else {
    for (const t of statement.trips) {
      const matName = matMap.get(t.materialId) ?? 'خامة'
      const price = getTripPriceForParty(t, party.type)
      const net = calcTrip(t).net
      const amount = getTripAmountForParty(t, party.type)
      entries.push({
        id: `t-${t.id}`,
        sortDate: t.date,
        sortOrder: 1,
        dateLabel: formatDate(t.date),
        qty: net,
        price,
        description: `إثبات توريد ${matName} - بون ${t.voucherNo} (${t.location})`,
        debit: isCustomer ? amount : 0,
        credit: isCustomer ? 0 : amount,
        rowType: 'trip',
      })
    }
  }

  for (const p of statement.payments) {
    let desc = ''
    if (p.kind === 'discount') {
      desc = p.notes?.trim() || 'خصم وتسوية'
    } else if (p.kind === 'custody') {
      desc = `عُهدة${p.notes ? ` (${p.notes})` : ''}`
    } else {
      desc = `صرف دفعة تحت الحساب${p.notes ? ` (${p.notes})` : ''}`
    }
    entries.push({
      id: `p-${p.id}`,
      sortDate: p.date,
      sortOrder: 2,
      dateLabel: formatDate(p.date),
      qty: null,
      price: null,
      description: desc,
      debit: isCustomer ? 0 : p.amount,
      credit: isCustomer ? p.amount : 0,
      rowType: p.kind,
    })
  }

  entries.sort((a, b) => a.sortDate.localeCompare(b.sortDate) || a.sortOrder - b.sortOrder)

  let running = round2(statement.summary.previousBalance)
  const rows: LedgerRow[] = [
    {
      id: 'opening',
      sortDate: '',
      dateLabel: '—',
      qty: null,
      price: null,
      description: 'رصيد سابق',
      debit: 0,
      credit: 0,
      balance: running,
      rowType: 'opening',
    },
  ]

  for (const e of entries) {
    const delta = isCustomer ? e.debit - e.credit : e.credit - e.debit
    running = round2(running + delta)
    rows.push({
      id: e.id,
      sortDate: e.sortDate,
      dateLabel: e.dateLabel,
      qty: e.qty,
      price: e.price,
      description: e.description,
      debit: e.debit,
      credit: e.credit,
      balance: running,
      rowType: e.rowType,
    })
  }

  return rows
}

export function getLastSalePrice(
  trips: Trip[],
  customerId: string,
  materialId: string,
): number | undefined {
  const matches = trips
    .filter((t) => t.customerId === customerId && t.materialId === materialId)
    .sort((a, b) => b.date.localeCompare(a.date))
  return matches[0]?.salePrice
}

export function getLastPurchasePrice(
  trips: Trip[],
  supplierId: string,
  materialId: string,
): number | undefined {
  const matches = trips
    .filter((t) => t.supplierId === supplierId && t.materialId === materialId)
    .sort((a, b) => b.date.localeCompare(a.date))
  return matches[0]?.purchasePrice
}

export function getUniqueLocations(trips: Trip[], truckStatements: TruckStatement[] = []): string[] {
  const set = new Set<string>()
  for (const t of trips) {
    if (t.location.trim()) set.add(t.location.trim())
  }
  for (const s of truckStatements) {
    for (const r of s.rows) {
      if (r.location.trim()) set.add(r.location.trim())
    }
  }
  return Array.from(set).sort()
}

export function getMonthTotals(data: AppData, ym: string) {
  const trips = data.trips.filter((t) => t.date.startsWith(ym))
  let sales = 0
  let purchases = 0
  let profit = 0
  let cubic = 0
  for (const t of trips) {
    const c = calcTrip(t)
    sales += c.saleTotal
    purchases += c.purchaseTotal
    profit += c.profit
    cubic += c.net
  }
  return {
    trips,
    count: trips.length,
    sales: round2(sales),
    purchases: round2(purchases),
    profit: round2(profit),
    cubic: round2(cubic),
  }
}

export const STANDARD_CRUSHER_MATERIALS = [
  'سن 1',
  'سن 1.5',
  'سن 3',
  'سن مخلوط',
  'طبقة',
  'طبقة مخلوط',
  'بودرة',
  'بودرة سمسمية',
] as const

export const STANDARD_QUARRY_MATERIALS = [
  'رمل',
  'رمل حرش',
  'رملة مهزوزة',
  'رملة حمراء',
  'تربة زلطية',
  'كولينا ناعمة',
  'كولينا مدبشة',
  'كوالينا',
  'تراب',
  'حيبة',
] as const

export function inferCrusherSourceKind(
  partyName?: string,
  rows?: Array<{ materialName: string }>,
): CrusherSourceKind {
  const name = (partyName ?? '').trim()
  if (/(محجر|مقلع)/.test(name) && !/(كسار|كسّار)/.test(name)) {
    return 'quarry'
  }
  if (/(كسار|كسّار)/.test(name)) {
    return 'crusher'
  }
  if (rows && rows.length > 0) {
    const nonEmpty = rows.map((r) => r.materialName.trim()).filter(Boolean)
    if (nonEmpty.length > 0) {
      const crusherSet = new Set<string>(STANDARD_CRUSHER_MATERIALS)
      const quarrySet = new Set<string>(STANDARD_QUARRY_MATERIALS)
      const allNonCrusher = nonEmpty.every((m) => !crusherSet.has(m))
      const hasQuarryMatch = nonEmpty.some(
        (m) => quarrySet.has(m) || /(رمل|زلطي|كولين|كوالين|تراب|حيب|دبش)/.test(m),
      )
      if (allNonCrusher && hasQuarryMatch) {
        return 'quarry'
      }
    }
  }
  return 'crusher'
}

export function formatWithdrawalsHeading(kind: CrusherSourceKind, partyName?: string): string {
  const name = (partyName ?? '').trim()
  if (!name) {
    return kind === 'quarry' ? 'مسحوبات محجر' : 'مسحوبات كسّارة'
  }
  if (/^مسحوبات\s+/.test(name)) return name
  if (kind === 'quarry') {
    if (/^(محجر|مقلع)(?:\s|$)/.test(name)) return `مسحوبات ${name}`
    return `مسحوبات محجر ${name}`
  }
  if (/^(كسارة|كسّارة)(?:\s|$)/.test(name)) return `مسحوبات ${name}`
  return `مسحوبات كسّارة ${name}`
}

export interface CrusherMaterialSummaryRow {
  materialName: string
  cubic: number
  price: number
  total: number
  count: number
}

export interface CrusherStatementSummary {
  materialRows: CrusherMaterialSummaryRow[]
  totalTrips: number
  totalCubic: number
  periodTotal: number
  previousBalance: number
  grandTotal: number
  paymentAmount: number
  remaining: number
}

export function calcCrusherStatementSummary(
  stmt: Pick<CrusherStatement, 'rows' | 'materialPrices' | 'previousBalance' | 'paymentAmount'> & {
    sourceKind?: CrusherSourceKind
    singleMaterialName?: string
  },
): CrusherStatementSummary {
  const grouped = new Map<string, { cubic: number; count: number }>()
  for (const r of stmt.rows) {
    const key = r.materialName.trim()
    if (!key) continue
    const cur = grouped.get(key)
    const cubic = Number(r.cubic) || 0
    if (cur) {
      cur.cubic += cubic
      cur.count += 1
    } else {
      grouped.set(key, { cubic, count: 1 })
    }
  }

  let orderedNames: string[]
  if (stmt.sourceKind === 'quarry') {
    orderedNames = []
    const preferred = stmt.singleMaterialName?.trim()
    if (preferred) orderedNames.push(preferred)
    for (const k of grouped.keys()) {
      if (!orderedNames.includes(k)) orderedNames.push(k)
    }
    if (orderedNames.length === 0) {
      for (const [k, v] of Object.entries(stmt.materialPrices ?? {})) {
        if (k.trim() && Number(v) > 0 && !orderedNames.includes(k.trim())) {
          orderedNames.push(k.trim())
        }
      }
    }
    if (orderedNames.length === 0) {
      orderedNames.push('رمل')
    }
  } else {
    orderedNames = [...STANDARD_CRUSHER_MATERIALS]
    for (const k of grouped.keys()) {
      if (!orderedNames.includes(k)) orderedNames.push(k)
    }
    for (const k of Object.keys(stmt.materialPrices ?? {})) {
      if (k.trim() && !orderedNames.includes(k.trim())) orderedNames.push(k.trim())
    }
  }

  let totalCubic = 0
  let totalTrips = 0
  let periodTotal = 0

  const materialRows: CrusherMaterialSummaryRow[] = orderedNames.map((materialName) => {
    const entry = grouped.get(materialName)
    const cubic = round2(entry?.cubic ?? 0)
    const count = entry?.count ?? 0
    const price = round2(Number(stmt.materialPrices?.[materialName]) || 0)
    const total = round2(cubic * price)
    totalCubic += cubic
    totalTrips += count
    periodTotal += total
    return { materialName, cubic, price, total, count }
  })

  const roundedTotalCubic = round2(totalCubic)
  const roundedPeriodTotal = round2(periodTotal)
  const previousBalance = round2(Number(stmt.previousBalance) || 0)
  const grandTotal = round2(roundedPeriodTotal + previousBalance)
  const paymentAmount = round2(Number(stmt.paymentAmount) || 0)
  const remaining = round2(grandTotal - paymentAmount)

  return {
    materialRows,
    totalTrips,
    totalCubic: roundedTotalCubic,
    periodTotal: roundedPeriodTotal,
    previousBalance,
    grandTotal,
    paymentAmount,
    remaining,
  }
}

export function normalizePlateKey(tractorPlate?: string, trailerPlate?: string): string {
  const combined = [tractorPlate ?? '', trailerPlate ?? '']
    .join('/')
    .replace(/\s+/g, '')
    .split(/[\/\-]+/)
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean)
  if (combined.length === 0) return 'unknown'
  return Array.from(new Set(combined)).sort().join('/')
}

export type ReconciliationStatus = 'matched' | 'shortage' | 'surplus' | 'cubic_diff'

export interface CrusherReconciliationRow {
  key: string
  displayPlate: string
  ownerNames: string[]
  crusherNames: string[]
  crusherTrips: number
  crusherMeters: number
  truckTrips: number
  truckMeters: number
  siteTrips: number
  siteMeters: number
  diffTrips: number // crusherTrips - truckTrips (>0 means shortage / missing from owner statement)
  diffMeters: number // crusherMeters - truckMeters
  status: ReconciliationStatus
  materialsSummary: string
  locationsSummary: string
}

export interface CrusherReconciliationSummary {
  rows: CrusherReconciliationRow[]
  totalCrusherTrips: number
  totalCrusherMeters: number
  totalTruckTrips: number
  totalTruckMeters: number
  shortageTrips: number
  shortageMeters: number
  diffMeters: number
}

export function buildCrusherReconciliation(
  crusherPartyId: string,
  from: string,
  to: string,
  crusherStatements: CrusherStatement[],
  truckStatements: TruckStatement[],
  parties: Party[],
  trucks: Truck[],
  trips: Trip[] = [],
  materials: Material[] = [],
): CrusherReconciliationSummary {
  const partyMap = new Map(parties.map((p) => [p.id, p.name]))
  const truckById = new Map(trucks.map((t) => [t.id, t]))
  const matMap = new Map(materials.map((m) => [m.id, m.name]))
  const truckOwnerByPlate = new Map<string, string>()
  for (const tr of trucks) {
    if (tr.supplierId) {
      const ownerName = partyMap.get(tr.supplierId)
      if (ownerName) {
        truckOwnerByPlate.set(normalizePlateKey(tr.plate, tr.trailerPlate), ownerName)
      }
    }
  }

  interface Bucket {
    displayPlate: string
    owners: Set<string>
    crushers: Set<string>
    crusherTrips: number
    crusherMeters: number
    truckTrips: number
    truckMeters: number
    siteTrips: number
    siteMeters: number
    materials: Set<string>
    locations: Set<string>
  }

  const buckets = new Map<string, Bucket>()
  const ensureBucket = (key: string, displayPlate: string): Bucket => {
    let b = buckets.get(key)
    if (!b) {
      b = {
        displayPlate: displayPlate || key,
        owners: new Set<string>(),
        crushers: new Set<string>(),
        crusherTrips: 0,
        crusherMeters: 0,
        truckTrips: 0,
        truckMeters: 0,
        siteTrips: 0,
        siteMeters: 0,
        materials: new Set<string>(),
        locations: new Set<string>(),
      }
      const inferredOwner = truckOwnerByPlate.get(key)
      if (inferredOwner) b.owners.add(inferredOwner)
      buckets.set(key, b)
    }
    return b
  }

  // 1. Aggregate crusher statement receipts in range
  for (const cs of crusherStatements) {
    if (crusherPartyId && cs.partyId !== crusherPartyId) continue
    const crusherName = partyMap.get(cs.partyId)
    for (const r of cs.rows) {
      if (from && r.receiptDate < from) continue
      if (to && r.receiptDate > to) continue
      const key = normalizePlateKey(r.tractorPlate, r.trailerPlate)
      const plateLabel = r.trailerPlate ? `${r.tractorPlate}/${r.trailerPlate}` : r.tractorPlate
      const b = ensureBucket(key, plateLabel)
      b.crusherTrips += 1
      b.crusherMeters += Number(r.cubic) || 0
      if (crusherName) b.crushers.add(crusherName)
      if (r.materialName.trim()) b.materials.add(r.materialName.trim())
    }
  }

  // 2. Aggregate truck statement rows linked to this crusher overlapping period
  for (const ts of truckStatements) {
    const overlapsPeriod =
      (!from || (ts.periodTo || ts.issueDate) >= from) &&
      (!to || (ts.periodFrom || ts.issueDate) <= to)
    if (!overlapsPeriod) continue
    const ownerName = partyMap.get(ts.partyId)

    for (const r of ts.rows) {
      if (!r.crusherPartyId) continue
      if (crusherPartyId && r.crusherPartyId !== crusherPartyId) continue
      const key = normalizePlateKey(r.tractorPlate, r.trailerPlate)
      const plateLabel = r.trailerPlate ? `${r.tractorPlate}/${r.trailerPlate}` : r.tractorPlate
      const b = ensureBucket(key, plateLabel)
      const rc = calcTruckStatementRow(r)
      b.truckTrips += Number(r.tripsCount) || 0
      b.truckMeters += rc.totalMeters
      const crusherName = partyMap.get(r.crusherPartyId)
      if (crusherName) b.crushers.add(crusherName)
      if (ownerName) b.owners.add(ownerName)
      if (r.materialName.trim()) b.materials.add(r.materialName.trim())
      if (r.location.trim()) b.locations.add(r.location.trim())
    }
  }

  // 3. Aggregate site/company trips linked to this crusher/quarry in range
  for (const t of trips) {
    if (!t.supplierId) continue
    if (crusherPartyId && t.supplierId !== crusherPartyId) continue
    if (from && t.date < from) continue
    if (to && t.date > to) continue
    const tr = truckById.get(t.truckId)
    if (!tr) continue
    const key = normalizePlateKey(tr.plate, tr.trailerPlate)
    const plateLabel = tr.trailerPlate ? `${tr.plate}/${tr.trailerPlate}` : tr.plate
    const b = ensureBucket(key, plateLabel)
    b.siteTrips += 1
    b.siteMeters += calcTrip(t).net
    const crusherName = partyMap.get(t.supplierId)
    if (crusherName) b.crushers.add(crusherName)
    const matName = matMap.get(t.materialId)
    if (matName) b.materials.add(matName)
    if (t.location.trim()) b.locations.add(t.location.trim())
  }

  let totalCrusherTrips = 0
  let totalCrusherMeters = 0
  let totalTruckTrips = 0
  let totalTruckMeters = 0
  let shortageTrips = 0
  let shortageMeters = 0

  const rows: CrusherReconciliationRow[] = Array.from(buckets.entries()).map(([key, b]) => {
    const crusherMeters = round2(b.crusherMeters)
    const effectiveTruckTrips = b.truckTrips > 0 ? b.truckTrips : b.siteTrips
    const effectiveTruckMeters = b.truckTrips > 0 ? round2(b.truckMeters) : round2(b.siteMeters)
    const diffTrips = b.crusherTrips - effectiveTruckTrips
    const diffMeters = round2(crusherMeters - effectiveTruckMeters)

    let status: ReconciliationStatus = 'matched'
    if (diffTrips > 0) status = 'shortage'
    else if (diffTrips < 0) status = 'surplus'
    else if (Math.abs(diffMeters) > 0.01) status = 'cubic_diff'

    totalCrusherTrips += b.crusherTrips
    totalCrusherMeters += crusherMeters
    totalTruckTrips += effectiveTruckTrips
    totalTruckMeters += effectiveTruckMeters
    if (diffTrips > 0) {
      shortageTrips += diffTrips
      shortageMeters += Math.max(0, diffMeters)
    }

    return {
      key,
      displayPlate: b.displayPlate,
      ownerNames: Array.from(b.owners),
      crusherNames: Array.from(b.crushers),
      crusherTrips: b.crusherTrips,
      crusherMeters,
      truckTrips: effectiveTruckTrips,
      truckMeters: effectiveTruckMeters,
      siteTrips: b.siteTrips,
      siteMeters: round2(b.siteMeters),
      diffTrips,
      diffMeters,
      status,
      materialsSummary: Array.from(b.materials).join('، ') || '—',
      locationsSummary: Array.from(b.locations).join('، ') || '—',
    }
  })

  const statusOrder: Record<ReconciliationStatus, number> = {
    shortage: 0,
    cubic_diff: 1,
    surplus: 2,
    matched: 3,
  }
  rows.sort((a, b) => statusOrder[a.status] - statusOrder[b.status] || b.diffTrips - a.diffTrips)

  return {
    rows,
    totalCrusherTrips,
    totalCrusherMeters: round2(totalCrusherMeters),
    totalTruckTrips,
    totalTruckMeters: round2(totalTruckMeters),
    shortageTrips,
    shortageMeters: round2(shortageMeters),
    diffMeters: round2(totalCrusherMeters - totalTruckMeters),
  }
}
