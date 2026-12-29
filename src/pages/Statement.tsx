import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, MessageCircle, Printer } from 'lucide-react'
import { useStore } from '../data/store'
import {
  buildLedgerRows,
  buildStatementData,
  calcTrip,
  getTripAmountForParty,
  getTripPriceForParty,
  round2,
} from '../lib/calc'
import { exportCsv } from '../lib/exportCsv'
import { formatDate, formatMoney, formatNumber, getLatestMonth, monthRange } from '../lib/format'
import { PrintHeader } from '../components/PrintHeader'

type StatementLayout = 'detailed' | 'ledger'

export function Statement() {
  const { data } = useStore()
  const [searchParams, setSearchParams] = useSearchParams()

  const defaultRange = useMemo(() => {
    const latest = getLatestMonth(data.trips.map((t) => t.date))
    return monthRange(latest)
  }, [data.trips])

  const queryPartyId = searchParams.get('partyId')
  const companyParties = useMemo(
    () => data.parties.filter((p) => p.type !== 'truck_owner'),
    [data.parties],
  )
  const selectableParties = companyParties.length > 0 ? companyParties : data.parties

  const initialPartyId =
    queryPartyId && selectableParties.some((p) => p.id === queryPartyId)
      ? queryPartyId
      : (selectableParties[0]?.id ?? '')

  const [partyId, setPartyId] = useState<string>(initialPartyId)
  const [from, setFrom] = useState<string>(defaultRange.from)
  const [to, setTo] = useState<string>(defaultRange.to)
  const [layout, setLayout] = useState<StatementLayout>('detailed')
  const [groupWeekly, setGroupWeekly] = useState<boolean>(true)

  useEffect(() => {
    if (queryPartyId && selectableParties.some((p) => p.id === queryPartyId)) {
      setPartyId(queryPartyId)
    } else if (!partyId && selectableParties[0]?.id) {
      setPartyId(selectableParties[0].id)
    }
  }, [queryPartyId, selectableParties, partyId])

  const party = useMemo(
    () => selectableParties.find((p) => p.id === partyId) ?? selectableParties[0],
    [selectableParties, partyId],
  )

  const materialMap = useMemo(
    () => new Map(data.materials.map((m) => [m.id, m.name])),
    [data.materials],
  )
  const truckMap = useMemo(() => new Map(data.trucks.map((t) => [t.id, t])), [data.trucks])

  const statement = useMemo(() => {
    if (!party) return null
    return buildStatementData(party, from, to, data.trips, data.payments)
  }, [party, from, to, data.trips, data.payments])

  const ledgerRows = useMemo(() => {
    if (!party || !statement) return []
    return buildLedgerRows(party, statement, data.materials, groupWeekly)
  }, [party, statement, data.materials, groupWeekly])

  const ledgerTotals = useMemo(() => {
    const debit = round2(ledgerRows.reduce((s, r) => s + r.debit, 0))
    const credit = round2(ledgerRows.reduce((s, r) => s + r.credit, 0))
    const balance = ledgerRows.length > 0 ? ledgerRows[ledgerRows.length - 1].balance : 0
    return { debit, credit, balance }
  }, [ledgerRows])

  const handlePartyChange = (nextId: string) => {
    setPartyId(nextId)
    setSearchParams({ partyId: nextId }, { replace: true })
  }

  const handleExport = () => {
    if (!party || !statement) return
    if (layout === 'detailed') {
      const headers = [
        'العدد',
        'النوع',
        'التاريخ',
        'الموقع',
        'بابور',
        'مقطورة',
        'رقم البون',
        'التكعيب',
        'الخصم',
        'بعد الخصم',
        'السعر',
        'الإجمالي',
      ]
      const rows = statement.trips.map((t, i) => {
        const c = calcTrip(t)
        const tr = truckMap.get(t.truckId)
        return [
          i + 1,
          materialMap.get(t.materialId) ?? '',
          formatDate(t.date),
          t.location,
          tr?.plate ?? '',
          tr?.trailerPlate ?? '',
          t.voucherNo,
          t.cubic,
          t.discount,
          c.net,
          getTripPriceForParty(t, party.type),
          getTripAmountForParty(t, party.type),
        ]
      })
      rows.push([])
      rows.push(['إجمالي المستحق', statement.summary.dueInPeriod])
      rows.push(['رصيد سابق', statement.summary.previousBalance])
      rows.push(['المجموع', statement.summary.totalWithPrevious])
      rows.push(['عُهدة', statement.summary.custodiesTotal])
      if (statement.summary.discounts > 0) {
        rows.push(['خصومات وتسويات', statement.summary.discounts])
      }
      rows.push(['دفعة من الحساب', statement.summary.paymentsTotal])
      rows.push(['المتبقي', statement.summary.remaining])
      exportCsv(`statement-${party.id}-${from}-to-${to}.csv`, headers, rows)
    } else {
      // Exact client order: التاريخ | الكمية | السعر | بيان | دائن | مدين | رصيد
      const headers = ['التاريخ', 'الكمية', 'السعر', 'بيان', 'دائن', 'مدين', 'رصيد']
      const rows = ledgerRows.map((r) => [
        r.dateLabel,
        r.qty ?? '',
        r.price ?? '',
        r.description,
        r.credit || '',
        r.debit || '',
        r.balance,
      ])
      exportCsv(`ledger-${party.id}-${from}-to-${to}.csv`, headers, rows)
    }
  }

  const handleWhatsApp = () => {
    if (!party || !statement) return
    const s = statement.summary
    const lines = [
      `*${data.company.name}*`,
      `كشف حساب: ${party.name}`,
      `الفترة: من ${formatDate(from)} إلى ${formatDate(to)}`,
      `عدد النقلات: ${s.tripsCount} (${formatNumber(s.totalNetCubic)} م3)`,
      `------------------`,
      `إجمالي المستحق: ${formatMoney(s.dueInPeriod)} ج.م`,
      `رصيد سابق: ${formatMoney(s.previousBalance)} ج.م`,
      `المجموع: ${formatMoney(s.totalWithPrevious)} ج.م`,
      `عُهدة: ${formatMoney(s.custodiesTotal)} ج.م`,
      s.discounts > 0 ? `خصومات وتسويات: ${formatMoney(s.discounts)} ج.م` : '',
      `دفعة من الحساب: ${formatMoney(s.paymentsTotal)} ج.م`,
      `*المتبقي: ${formatMoney(s.remaining)} ج.م*`,
      `------------------`,
      `ت: ${data.company.phones}`,
    ].filter(Boolean)
    window.open(
      `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`,
      '_blank',
      'noopener,noreferrer',
    )
  }

  if (!party || !statement) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500">
        لا توجد شركات مسجلة لعرض كشف حساب لها.
      </div>
    )
  }

  const customers = data.parties.filter((p) => p.type === 'customer')
  const suppliers = data.parties.filter((p) => p.type === 'supplier')
  const { summary } = statement

  return (
    <div className="space-y-4">
      {/* Screen Header */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-brand-900">كشف حساب الشركات</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            تفصيلي بالبونات (بابور / مقطورة) أو كشف حساب دائن ومدين
          </p>
        </div>
        <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2 rounded-xl bg-brand-900 text-white text-xs sm:text-sm font-bold hover:bg-brand-800 shadow-sm"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>طباعة</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs sm:text-sm font-semibold hover:bg-slate-50 shadow-sm"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={handleWhatsApp}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-bold hover:bg-emerald-700 shadow-sm"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>واتساب</span>
          </button>
        </div>
      </div>

      {/* Controls Card */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs font-bold text-slate-600 mb-1">الشركة / العميل / المورد</label>
            <select
              value={party.id}
              onChange={(e) => handlePartyChange(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-semibold bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
            >
              <optgroup label="العملاء / الشركات">
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="الموردين / المحاجر">
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">من تاريخ</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">إلى تاريخ</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl self-start">
            <button
              type="button"
              onClick={() => setLayout('detailed')}
              className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                layout === 'detailed'
                  ? 'bg-white text-brand-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              تفصيلي بالبونات
            </button>
            <button
              type="button"
              onClick={() => setLayout('ledger')}
              className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                layout === 'ledger'
                  ? 'bg-white text-brand-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              دائن ومدين
            </button>
          </div>

          {layout === 'ledger' && (
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={groupWeekly}
                onChange={(e) => setGroupWeekly(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-brand-900 focus:ring-brand-500"
              />
              تجميع أسبوعي (من السبت للجمعة)
            </label>
          )}
        </div>
      </div>

      {/* Printable Statement Sheet */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6 print-container">
        <PrintHeader
          company={data.company}
          party={party}
          from={from}
          to={to}
          layoutLabel={layout === 'detailed' ? 'كشف حساب تفصيلي بالبونات' : 'كشف حساب دائن ومدين'}
        />

        {/* On-screen statement identity bar */}
        <div className="no-print mb-4 pb-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  party.type === 'customer'
                    ? 'bg-blue-100 text-brand-900'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {party.type === 'customer' ? 'عميل / شركة' : 'مورد / محجر'}
              </span>
              <h3 className="text-lg font-extrabold text-slate-900">{party.name}</h3>
            </div>
            {party.notes && <p className="text-xs text-slate-500 mt-0.5">{party.notes}</p>}
          </div>
          <div className="text-xs text-slate-600 tabular-nums">
            الفترة: <span className="font-bold">{formatDate(from)}</span> إلى{' '}
            <span className="font-bold">{formatDate(to)}</span>
          </div>
        </div>

        {/* Form #2: Detailed Trips with split السيارة -> بابور | مقطورة */}
        {layout === 'detailed' && (
          <div className="space-y-5">
            {/* Mobile Cards View (< md, hidden in print) */}
            <div className="md:hidden no-print space-y-2.5">
              {statement.trips.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-400">
                  لا توجد نقلات في هذه الفترة
                </div>
              ) : (
                statement.trips.map((t, idx) => {
                  const c = calcTrip(t)
                  const tr = truckMap.get(t.truckId)
                  const price = getTripPriceForParty(t, party.type)
                  const amount = getTripAmountForParty(t, party.type)
                  return (
                    <div
                      key={t.id}
                      className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[10px] font-bold bg-brand-900 text-white px-1.5 py-0.5 rounded tabular-nums shrink-0">
                            {idx + 1}
                          </span>
                          <span className="text-sm font-extrabold text-slate-900 truncate">
                            {materialMap.get(t.materialId) ?? '—'}
                          </span>
                          <span className="text-[11px] font-bold bg-blue-50 text-brand-900 px-2 py-0.5 rounded-full tabular-nums shrink-0">
                            بون {t.voucherNo}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                          {formatDate(t.date)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-slate-600">
                        <span>{t.location}</span>
                        <span className="tabular-nums">
                          بابور: <strong className="text-slate-800">{tr?.plate ?? '—'}</strong>
                          {tr?.trailerPlate ? (
                            <>
                              {' '}
                              • مقطورة:{' '}
                              <strong className="text-slate-800">{tr.trailerPlate}</strong>
                            </>
                          ) : null}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 bg-slate-50 rounded-lg p-2 text-center text-xs">
                        <div>
                          <div className="text-[10px] text-slate-400">الصافي</div>
                          <div className="font-bold text-slate-800 tabular-nums">
                            {formatNumber(c.net)} م3
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">السعر</div>
                          <div className="font-bold text-slate-800 tabular-nums">
                            {formatMoney(price)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">الإجمالي</div>
                          <div className="font-extrabold text-brand-900 tabular-nums">
                            {formatMoney(amount)}
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })
              )}

              {/* Mobile Totals Card */}
              <div className="rounded-xl bg-slate-100 border-2 border-slate-300 p-3 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <div className="text-slate-500">الإجمالي ({summary.tripsCount} نقلة)</div>
                  <div className="font-extrabold text-brand-900 text-sm tabular-nums">
                    {formatMoney(summary.dueInPeriod)} ج.م
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">إجمالي التكعيب / الصافي</div>
                  <div className="font-extrabold text-slate-900 text-sm tabular-nums">
                    {formatNumber(summary.totalCubic)} / {formatNumber(summary.totalNetCubic)} م3
                  </div>
                </div>
              </div>
            </div>

            <div className="hidden md:block print-show-table overflow-x-auto print-table-wrap">
              <table className="w-full text-xs sm:text-sm print-table border border-slate-300 border-collapse">
                <thead className="bg-brand-900 text-white">
                  <tr>
                    <th rowSpan={2} className="py-2 px-2 text-center font-bold border border-brand-800 whitespace-nowrap">
                      العدد
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      النوع
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      التاريخ
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      الموقع
                    </th>
                    <th colSpan={2} className="py-1.5 px-2 text-center font-bold border border-brand-800 whitespace-nowrap">
                      السيارة
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      رقم البون
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      التكعيب
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      الخصم
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      بعد الخصم
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      السعر
                    </th>
                    <th rowSpan={2} className="py-2 px-2 text-right font-bold border border-brand-800 whitespace-nowrap">
                      الإجمالي
                    </th>
                  </tr>
                  <tr>
                    <th className="py-1 px-2 text-center font-bold border border-brand-800 whitespace-nowrap">
                      بابور
                    </th>
                    <th className="py-1 px-2 text-center font-bold border border-brand-800 whitespace-nowrap">
                      مقطورة
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {statement.trips.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-8 text-center text-slate-400">
                        لا توجد نقلات في هذه الفترة
                      </td>
                    </tr>
                  ) : (
                    statement.trips.map((t, idx) => {
                      const c = calcTrip(t)
                      const tr = truckMap.get(t.truckId)
                      const price = getTripPriceForParty(t, party.type)
                      const amount = getTripAmountForParty(t, party.type)
                      return (
                        <tr key={t.id} className="odd:bg-white even:bg-slate-50/50">
                          <td className="py-1.5 px-2 text-center border border-slate-200 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap">
                            {materialMap.get(t.materialId) ?? '—'}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap tabular-nums">
                            {formatDate(t.date)}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap">
                            {t.location}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-200 text-center whitespace-nowrap tabular-nums">
                            {tr?.plate ?? '—'}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-200 text-center whitespace-nowrap tabular-nums">
                            {tr?.trailerPlate ?? '—'}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap tabular-nums">
                            {t.voucherNo}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap tabular-nums">
                            {formatNumber(t.cubic)}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap tabular-nums">
                            {formatNumber(t.discount)}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap tabular-nums font-semibold">
                            {formatNumber(c.net)}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap tabular-nums">
                            {formatMoney(price)}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-200 whitespace-nowrap tabular-nums font-bold">
                            {formatMoney(amount)}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
                <tfoot className="bg-slate-100 font-extrabold text-slate-900">
                  <tr>
                    <td colSpan={7} className="py-2 px-2 border border-slate-300 text-right">
                      الإجمالي ({summary.tripsCount} نقلة)
                    </td>
                    <td className="py-2 px-2 border border-slate-300 tabular-nums whitespace-nowrap">
                      {formatNumber(summary.totalCubic)}
                    </td>
                    <td className="py-2 px-2 border border-slate-300 tabular-nums whitespace-nowrap">
                      {formatNumber(summary.totalDiscountCubic)}
                    </td>
                    <td className="py-2 px-2 border border-slate-300 tabular-nums whitespace-nowrap">
                      {formatNumber(summary.totalNetCubic)}
                    </td>
                    <td className="py-2 px-2 border border-slate-300">—</td>
                    <td className="py-2 px-2 border border-slate-300 tabular-nums whitespace-nowrap text-brand-900">
                      {formatMoney(summary.dueInPeriod)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Summary Box matching handwritten sheet line by line + Payments table */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              <div className="print-summary-box rounded-xl border-2 border-brand-900 overflow-hidden">
                <div className="bg-brand-900 text-white px-4 py-2 text-sm font-bold">
                  ملخص التصفية
                </div>
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-slate-200">
                    <tr>
                      <td className="py-2 px-4 font-semibold text-slate-700">إجمالي المستحق</td>
                      <td className="py-2 px-4 text-left font-bold tabular-nums">
                        {formatMoney(summary.dueInPeriod)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-4 font-semibold text-slate-700">رصيد سابق</td>
                      <td className="py-2 px-4 text-left font-bold tabular-nums">
                        {formatMoney(summary.previousBalance)}
                      </td>
                    </tr>
                    <tr className="bg-slate-50">
                      <td className="py-2 px-4 font-extrabold text-slate-900">المجموع</td>
                      <td className="py-2 px-4 text-left font-extrabold tabular-nums">
                        {formatMoney(summary.totalWithPrevious)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-4 font-semibold text-slate-700">عُهدة</td>
                      <td className="py-2 px-4 text-left font-bold tabular-nums text-amber-800">
                        {formatMoney(summary.custodiesTotal)}
                      </td>
                    </tr>
                    {summary.discounts > 0 && (
                      <tr>
                        <td className="py-2 px-4 font-semibold text-slate-700">خصومات وتسويات</td>
                        <td className="py-2 px-4 text-left font-bold tabular-nums text-rose-700">
                          {formatMoney(summary.discounts)}
                        </td>
                      </tr>
                    )}
                    <tr>
                      <td className="py-2 px-4 font-semibold text-slate-700">دفعة من الحساب</td>
                      <td className="py-2 px-4 text-left font-bold tabular-nums text-emerald-700">
                        {formatMoney(summary.paymentsTotal)}
                      </td>
                    </tr>
                    <tr className="bg-blue-50 border-t-2 border-brand-900">
                      <td className="py-2.5 px-4 text-base font-extrabold text-brand-900">
                        المتبقي
                      </td>
                      <td className="py-2.5 px-4 text-left text-base font-extrabold tabular-nums text-brand-900">
                        {formatMoney(summary.remaining)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="print-summary-box rounded-xl border border-slate-300 overflow-hidden">
                <div className="bg-slate-100 text-slate-800 px-4 py-2 text-sm font-bold border-b border-slate-300">
                  الدفعات والعُهد والخصومات خلال الفترة
                </div>
                {/* Mobile stacked payments */}
                <div className="md:hidden no-print divide-y divide-slate-100">
                  {statement.payments.length === 0 ? (
                    <div className="py-5 text-center text-xs text-slate-400">
                      لا توجد حركات مالية في هذه الفترة
                    </div>
                  ) : (
                    statement.payments.map((p) => (
                      <div key={p.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-bold text-slate-800">
                            {p.kind === 'discount'
                              ? 'خصم / تسوية'
                              : p.kind === 'custody'
                                ? 'عُهدة'
                                : 'دفعة من الحساب'}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {formatDate(p.date)} • {p.method}
                          </div>
                        </div>
                        <div className="font-extrabold text-slate-900 tabular-nums text-sm">
                          {formatMoney(p.amount)} ج.م
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <div className="hidden md:block print-show-table">
                <table className="w-full text-xs sm:text-sm print-table">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="py-2 px-3 text-right font-bold border-b border-slate-200">
                        التاريخ
                      </th>
                      <th className="py-2 px-3 text-right font-bold border-b border-slate-200">
                        النوع
                      </th>
                      <th className="py-2 px-3 text-right font-bold border-b border-slate-200">
                        الطريقة
                      </th>
                      <th className="py-2 px-3 text-left font-bold border-b border-slate-200">
                        المبلغ
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {statement.payments.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-5 text-center text-slate-400">
                          لا توجد حركات مالية في هذه الفترة
                        </td>
                      </tr>
                    ) : (
                      statement.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2 px-3 tabular-nums whitespace-nowrap">
                            {formatDate(p.date)}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            {p.kind === 'discount'
                              ? 'خصم / تسوية'
                              : p.kind === 'custody'
                                ? 'عُهدة'
                                : 'دفعة من الحساب'}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">{p.method}</td>
                          <td className="py-2 px-3 text-left font-bold tabular-nums whitespace-nowrap">
                            {formatMoney(p.amount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Form #3: Exact handwritten order: التاريخ | الكمية | السعر | بيان | دائن | مدين | رصيد */}
        {layout === 'ledger' && (
          <div className="space-y-4">
            {/* Mobile Bank-Statement Style Cards (< md, hidden in print) */}
            <div className="md:hidden no-print space-y-2.5">
              {ledgerRows.map((row) => (
                <div
                  key={row.id}
                  className={`rounded-xl border p-3 space-y-2 ${
                    row.rowType === 'opening'
                      ? 'bg-slate-100 border-slate-300'
                      : row.rowType === 'payment'
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : row.rowType === 'custody'
                          ? 'bg-amber-50/60 border-amber-200'
                          : row.rowType === 'discount'
                            ? 'bg-rose-50/50 border-rose-200'
                            : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-bold text-slate-900 leading-snug">
                      {row.description}
                    </div>
                    <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                      {row.dateLabel}
                    </span>
                  </div>
                  {row.qty !== null && row.price !== null && (
                    <div className="text-xs text-slate-600 tabular-nums">
                      الكمية: <strong>{formatNumber(row.qty)}</strong> م3 × السعر:{' '}
                      <strong>{formatMoney(row.price)}</strong> ج.م
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-1.5 bg-white/80 rounded-lg p-2 border border-slate-200/70 text-center text-xs">
                    <div>
                      <div className="text-[10px] text-slate-400">دائن</div>
                      <div className="font-bold text-emerald-700 tabular-nums">
                        {row.credit > 0 ? formatMoney(row.credit) : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">مدين</div>
                      <div className="font-bold text-slate-800 tabular-nums">
                        {row.debit > 0 ? formatMoney(row.debit) : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">الرصيد</div>
                      <div className="font-extrabold text-brand-900 tabular-nums">
                        {formatMoney(row.balance)}
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              <div className="rounded-xl bg-blue-50 border-2 border-brand-900 p-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div>
                  <div className="text-slate-600">مجموع الدائن</div>
                  <div className="font-extrabold text-emerald-700 tabular-nums mt-0.5">
                    {formatMoney(ledgerTotals.credit)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-600">مجموع المدين</div>
                  <div className="font-extrabold text-slate-900 tabular-nums mt-0.5">
                    {formatMoney(ledgerTotals.debit)}
                  </div>
                </div>
                <div>
                  <div className="text-brand-900 font-bold">الرصيد النهائي</div>
                  <div className="font-extrabold text-brand-900 tabular-nums mt-0.5">
                    {formatMoney(ledgerTotals.balance)}
                  </div>
                </div>
              </div>
            </div>

            <div className="hidden md:block print-show-table overflow-x-auto print-table-wrap">
              <table className="w-full text-xs sm:text-sm print-table border border-slate-300 border-collapse">
                <thead className="bg-brand-900 text-white">
                  <tr>
                    <th className="py-2.5 px-2.5 text-right font-bold border border-brand-800 whitespace-nowrap">
                      التاريخ
                    </th>
                    <th className="py-2.5 px-2.5 text-right font-bold border border-brand-800 whitespace-nowrap">
                      الكمية
                    </th>
                    <th className="py-2.5 px-2.5 text-right font-bold border border-brand-800 whitespace-nowrap">
                      السعر
                    </th>
                    <th className="py-2.5 px-2.5 text-right font-bold border border-brand-800">
                      بيان
                    </th>
                    <th className="py-2.5 px-2.5 text-right font-bold border border-brand-800 whitespace-nowrap">
                      دائن (ج.م)
                    </th>
                    <th className="py-2.5 px-2.5 text-right font-bold border border-brand-800 whitespace-nowrap">
                      مدين (ج.م)
                    </th>
                    <th className="py-2.5 px-2.5 text-right font-bold border border-brand-800 whitespace-nowrap">
                      رصيد (ج.م)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ledgerRows.map((row) => (
                    <tr
                      key={row.id}
                      className={
                        row.rowType === 'opening'
                          ? 'bg-slate-100 font-bold'
                          : row.rowType === 'payment'
                            ? 'bg-emerald-50/40'
                            : row.rowType === 'custody'
                              ? 'bg-amber-50/50'
                              : row.rowType === 'discount'
                                ? 'bg-rose-50/40'
                                : 'bg-white'
                      }
                    >
                      <td className="py-2 px-2.5 border border-slate-200 whitespace-nowrap tabular-nums">
                        {row.dateLabel}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 whitespace-nowrap tabular-nums">
                        {row.qty !== null ? formatNumber(row.qty) : ''}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 whitespace-nowrap tabular-nums">
                        {row.price !== null ? formatMoney(row.price) : ''}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 wrap-cell font-medium">
                        {row.description}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 whitespace-nowrap tabular-nums font-semibold">
                        {row.credit > 0 ? formatMoney(row.credit) : ''}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 whitespace-nowrap tabular-nums font-semibold">
                        {row.debit > 0 ? formatMoney(row.debit) : ''}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 whitespace-nowrap tabular-nums font-extrabold text-brand-900">
                        {formatMoney(row.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-100 font-extrabold text-slate-900">
                  <tr>
                    <td colSpan={4} className="py-2.5 px-3 border border-slate-300 text-right">
                      المجموع
                    </td>
                    <td className="py-2.5 px-2.5 border border-slate-300 tabular-nums whitespace-nowrap">
                      {formatMoney(ledgerTotals.credit)}
                    </td>
                    <td className="py-2.5 px-2.5 border border-slate-300 tabular-nums whitespace-nowrap">
                      {formatMoney(ledgerTotals.debit)}
                    </td>
                    <td className="py-2.5 px-2.5 border border-slate-300 tabular-nums whitespace-nowrap text-brand-900">
                      {formatMoney(ledgerTotals.balance)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {/* Print Signature Lines */}
        <div className="print-only print-signatures mt-10 pt-4 grid grid-cols-3 gap-6 text-center text-xs">
          <div>
            <div className="font-bold mb-8">توقيع الحسابات</div>
            <div className="border-t border-black pt-1">................................</div>
          </div>
          <div>
            <div className="font-bold mb-8">المستلم / العميل</div>
            <div className="border-t border-black pt-1">................................</div>
          </div>
          <div>
            <div className="font-bold mb-8">يعتمد / {data.company.name}</div>
            <div className="border-t border-black pt-1">................................</div>
          </div>
        </div>
      </div>
    </div>
  )
}
