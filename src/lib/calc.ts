import type {
  AppData,
  Material,
  Party,
  Payment,
  Trip,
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

export function getPartyTrips(trips: Trip[], party: Party): Trip[] {
  if (party.type === 'customer') {
    return trips.filter((t) => t.customerId === party.id)
  }
  return trips.filter((t) => t.supplierId === party.id)
}

export function getTripAmountForParty(trip: Trip, partyType: Party['type']): number {
  const c = calcTrip(trip)
  return partyType === 'customer' ? c.saleTotal : c.purchaseTotal
}

export function getTripPriceForParty(trip: Trip, partyType: Party['type']): number {
  return partyType === 'customer' ? trip.salePrice : trip.purchasePrice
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
  const isCustomer = party.type === 'customer'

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
