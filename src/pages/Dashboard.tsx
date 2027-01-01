import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  Banknote,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  ShoppingCart,
} from 'lucide-react'
import { useStore } from '../data/store'
import { StatCard } from '../components/StatCard'
import { calcPartyBalance, calcTrip, getMonthTotals } from '../lib/calc'
import { formatDate, formatMoney, formatMonthLabel, formatNumber, getLatestMonth, monthRange } from '../lib/format'

export function Dashboard() {
  const { data } = useStore()

  const availableMonths = useMemo(() => {
    const set = new Set<string>()
    for (const t of data.trips) set.add(t.date.slice(0, 7))
    for (const p of data.payments) set.add(p.date.slice(0, 7))
    const list = Array.from(set).filter(Boolean).sort().reverse()
    return list.length > 0 ? list : [getLatestMonth([])]
  }, [data.trips, data.payments])

  const defaultMonth = useMemo(
    () => getLatestMonth(data.trips.map((t) => t.date)),
    [data.trips],
  )

  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth)
  const activeMonth = availableMonths.includes(selectedMonth) ? selectedMonth : defaultMonth

  const monthStats = useMemo(() => getMonthTotals(data, activeMonth), [data, activeMonth])

  const customerBalances = useMemo(
    () =>
      data.parties
        .filter((p) => p.type === 'customer' || p.type === 'warehouse')
        .map((p) => ({ party: p, balance: calcPartyBalance(p, data.trips, data.payments) }))
        .sort((a, b) => b.balance - a.balance),
    [data.parties, data.trips, data.payments],
  )

  const supplierBalances = useMemo(
    () =>
      data.parties
        .filter((p) => p.type === 'supplier')
        .map((p) => ({ party: p, balance: calcPartyBalance(p, data.trips, data.payments) }))
        .sort((a, b) => b.balance - a.balance),
    [data.parties, data.trips, data.payments],
  )

  const totalCustomersDue = useMemo(
    () => customerBalances.reduce((s, r) => s + r.balance, 0),
    [customerBalances],
  )

  const totalSuppliersDue = useMemo(
    () => supplierBalances.reduce((s, r) => s + r.balance, 0),
    [supplierBalances],
  )

  const dailyBars = useMemo(() => {
    const { to } = monthRange(activeMonth)
    const daysInMonth = Number(to.slice(8, 10)) || 31
    const counts = Array.from({ length: daysInMonth }, (_, i) => ({
      day: i + 1,
      count: 0,
      cubic: 0,
    }))
    for (const t of monthStats.trips) {
      const d = Number(t.date.slice(8, 10))
      if (d >= 1 && d <= daysInMonth) {
        counts[d - 1].count += 1
        counts[d - 1].cubic += calcTrip(t).net
      }
    }
    const max = Math.max(1, ...counts.map((c) => c.count))
    return { counts, max }
  }, [activeMonth, monthStats.trips])

  const last10Trips = useMemo(() => {
    return [...data.trips]
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
      .slice(0, 10)
  }, [data.trips])

  const partyMap = useMemo(() => new Map(data.parties.map((p) => [p.id, p.name])), [data.parties])
  const materialMap = useMemo(
    () => new Map(data.materials.map((m) => [m.id, m.name])),
    [data.materials],
  )
  const truckMap = useMemo(
    () => new Map(data.trucks.map((t) => [t.id, t])),
    [data.trucks],
  )

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-brand-900">التقارير والإحصائيات</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            ملخص التوريدات والأرباح والأرصدة الحالية
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="dash-month" className="text-sm font-semibold text-slate-600">
            الشهر:
          </label>
          <select
            id="dash-month"
            value={activeMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-semibold text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatMonthLabel(ym)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
        <StatCard
          label="مبيعات الشهر"
          value={`${formatMoney(monthStats.sales)} ج.م`}
          sublabel={`${formatNumber(monthStats.cubic)} م3 إجمالي التكعيب`}
          icon={Banknote}
          accent="blue"
        />
        <StatCard
          label="مشتريات الشهر"
          value={`${formatMoney(monthStats.purchases)} ج.م`}
          sublabel="مستحقات شركات النقل والمحاجر"
          icon={ShoppingCart}
          accent="amber"
        />
        <StatCard
          label="صافي الربح"
          value={`${formatMoney(monthStats.profit)} ج.م`}
          sublabel={
            monthStats.sales > 0
              ? `هامش ربح ${formatNumber((monthStats.profit / monthStats.sales) * 100, 1)}%`
              : 'لا توجد مبيعات في هذا الشهر'
          }
          icon={TrendingUp}
          accent="emerald"
        />
        <StatCard
          label="عدد النقلات"
          value={`${formatNumber(monthStats.count, 0)} نقلة`}
          sublabel={`خلال ${formatMonthLabel(activeMonth)}`}
          icon={Truck}
          accent="slate"
        />
        <StatCard
          label="إجمالي مستحق على العملاء"
          value={`${formatMoney(totalCustomersDue)} ج.م`}
          sublabel={`${customerBalances.length} عميل ومخزن مسجل`}
          icon={Users}
          accent="blue"
        />
        <StatCard
          label="إجمالي مستحق للموردين"
          value={`${formatMoney(totalSuppliersDue)} ج.م`}
          sublabel={`${supplierBalances.length} مورد / شركة نقل`}
          icon={Wallet}
          accent="rose"
        />
      </div>

      {/* Chart + Top Customer Balances */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Daily trips CSS bar chart */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">النقلات اليومية</h3>
              <p className="text-xs text-slate-500">{formatMonthLabel(activeMonth)}</p>
            </div>
            <span className="text-xs font-semibold bg-blue-50 text-brand-900 px-2.5 py-1 rounded-full">
              {monthStats.count} نقلة
            </span>
          </div>

          <p className="md:hidden text-[11px] text-slate-400 mb-1">
            اسحب أفقياً لعرض باقي أيام الشهر ←
          </p>
          <div className="overflow-x-auto pb-2">
            <div className="flex items-end gap-1.5 min-w-[520px] h-48 pt-6 border-b border-slate-200 px-1">
              {dailyBars.counts.map((item) => {
                const heightPct = item.count > 0 ? Math.max(8, (item.count / dailyBars.max) * 100) : 0
                return (
                  <div
                    key={item.day}
                    className="flex-1 flex flex-col items-center justify-end h-full group relative"
                    title={`يوم ${item.day}: ${item.count} نقلة (${formatNumber(item.cubic)} م3)`}
                  >
                    {item.count > 0 && (
                      <span className="text-[10px] font-bold text-brand-900 mb-1 tabular-nums">
                        {item.count}
                      </span>
                    )}
                    <div
                      className={`w-full rounded-t-md transition-all ${
                        item.count > 0
                          ? 'bg-brand-800 group-hover:bg-brand-500'
                          : 'bg-slate-100 h-1'
                      }`}
                      style={item.count > 0 ? { height: `${heightPct}%` } : undefined}
                    />
                  </div>
                )
              })}
            </div>
            <div className="flex gap-1.5 min-w-[520px] px-1 mt-1.5">
              {dailyBars.counts.map((item) => (
                <div
                  key={item.day}
                  className="flex-1 text-center text-[10px] text-slate-500 tabular-nums"
                >
                  {item.day}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Top Customer Balances */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-slate-900">أرصدة العملاء</h3>
            <Link
              to="/parties"
              className="text-xs font-semibold text-brand-700 hover:text-brand-900 flex items-center gap-1"
            >
              الكل
              <ArrowLeft className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="space-y-2.5 flex-1">
            {customerBalances.map(({ party, balance }) => (
              <Link
                key={party.id}
                to={`/statement?partyId=${party.id}`}
                className="block p-3 rounded-xl border border-slate-100 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-800 truncate">{party.name}</div>
                    {party.notes && (
                      <div className="text-[11px] text-slate-500 truncate">{party.notes}</div>
                    )}
                  </div>
                  <div className="text-left shrink-0">
                    <div className="text-sm font-extrabold text-brand-900 tabular-nums">
                      {formatMoney(balance)}
                    </div>
                    <div className="text-[10px] text-slate-400">ج.م مستحق</div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
          <div className="mt-4 pt-3 border-t border-slate-200">
            <div className="text-xs font-bold text-slate-500 mb-2">أرصدة الموردين</div>
            <div className="space-y-1.5">
              {supplierBalances.map(({ party, balance }) => (
                <Link
                  key={party.id}
                  to={`/statement?partyId=${party.id}`}
                  className="flex items-center justify-between text-xs py-1 px-2 rounded-lg hover:bg-slate-50"
                >
                  <span className="font-semibold text-slate-700 truncate">{party.name}</span>
                  <span className="font-bold text-rose-700 tabular-nums shrink-0 mr-2">
                    {formatMoney(balance)}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Last 10 trips */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">آخر 10 نقلات</h3>
          <Link
            to="/trips"
            className="text-xs font-semibold text-brand-700 hover:text-brand-900 flex items-center gap-1"
          >
            عرض سجل النقلات
            <ArrowLeft className="w-3.5 h-3.5" />
          </Link>
        </div>
        {/* Mobile Stacked Last 10 Trips (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {last10Trips.map((t) => {
            const c = calcTrip(t)
            const tr = truckMap.get(t.truckId)
            return (
              <div key={t.id} className="p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 truncate">
                    {partyMap.get(t.customerId) ?? '—'}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                    {formatDate(t.date)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                  <span className="font-semibold text-brand-900">
                    {materialMap.get(t.materialId) ?? '—'}
                  </span>
                  <span>• {t.location}</span>
                  <span className="tabular-nums">• بون {t.voucherNo}</span>
                  {tr && (
                    <span className="tabular-nums">
                      • {tr.trailerPlate ? `${tr.plate}/${tr.trailerPlate}` : tr.plate}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5 bg-slate-50 rounded-lg p-2 text-center text-xs mt-1">
                  <div>
                    <div className="text-[10px] text-slate-400">التكعيب</div>
                    <div className="font-bold tabular-nums">{formatNumber(c.net)} م3</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">الإجمالي</div>
                    <div className="font-extrabold text-brand-900 tabular-nums">
                      {formatMoney(c.saleTotal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">الربح</div>
                    <div className="font-extrabold text-emerald-700 tabular-nums">
                      {formatMoney(c.profit)}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs">
              <tr>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">التاريخ</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">العميل</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">النوع</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">الموقع</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">السيارة</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">البون</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">التكعيب</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">الإجمالي</th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">الربح</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {last10Trips.map((t) => {
                const c = calcTrip(t)
                const tr = truckMap.get(t.truckId)
                return (
                  <tr key={t.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                      {formatDate(t.date)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap font-medium text-slate-800">
                      {partyMap.get(t.customerId) ?? '—'}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {materialMap.get(t.materialId) ?? '—'}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">{t.location}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                      {tr ? (tr.trailerPlate ? `${tr.plate}/${tr.trailerPlate}` : tr.plate) : '—'}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">{t.voucherNo}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                      {formatNumber(c.net)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap tabular-nums font-bold text-brand-900">
                      {formatMoney(c.saleTotal)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap tabular-nums font-bold text-emerald-700">
                      {formatMoney(c.profit)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
