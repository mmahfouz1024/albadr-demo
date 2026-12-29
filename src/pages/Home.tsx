import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  BarChart3,
  CreditCard,
  FileSpreadsheet,
  Settings,
  Truck,
  Users,
} from 'lucide-react'
import { useStore } from '../data/store'
import { calcPartyBalance, getMonthTotals } from '../lib/calc'
import { formatMoney, formatMonthLabel, getLatestMonth } from '../lib/format'

export function Home() {
  const { data } = useStore()

  const latestMonth = useMemo(
    () => getLatestMonth(data.trips.map((t) => t.date)),
    [data.trips],
  )

  const monthStats = useMemo(() => getMonthTotals(data, latestMonth), [data, latestMonth])

  const customers = useMemo(
    () => data.parties.filter((p) => p.type === 'customer'),
    [data.parties],
  )
  const suppliers = useMemo(
    () => data.parties.filter((p) => p.type === 'supplier'),
    [data.parties],
  )

  const totalCustomersDue = useMemo(
    () =>
      customers.reduce((sum, p) => sum + calcPartyBalance(p, data.trips, data.payments), 0),
    [customers, data.trips, data.payments],
  )

  const totalSuppliersDue = useMemo(
    () =>
      suppliers.reduce((sum, p) => sum + calcPartyBalance(p, data.trips, data.payments), 0),
    [suppliers, data.trips, data.payments],
  )

  const tiles = [
    {
      to: '/trips',
      title: 'النقلات والبونات',
      subtitle: 'تسجيل وبحث النقلات والربح',
      badge: `${data.trips.length} نقلة`,
      icon: Truck,
      iconWrap: 'bg-blue-50 text-blue-700',
      badgeCls: 'bg-blue-50 text-blue-800 border-blue-200',
    },
    {
      to: '/statement',
      title: 'كشف الحساب',
      subtitle: 'كشف تفصيلي أو مدين/دائن',
      badge: 'طباعة وواتساب',
      icon: FileSpreadsheet,
      iconWrap: 'bg-indigo-50 text-brand-900',
      badgeCls: 'bg-indigo-50 text-brand-900 border-indigo-200',
    },
    {
      to: '/parties',
      title: 'العملاء والموردين',
      subtitle: 'الأرصدة وحسابات الجهات',
      badge: `${customers.length} عملاء • ${suppliers.length} موردين`,
      icon: Users,
      iconWrap: 'bg-cyan-50 text-cyan-700',
      badgeCls: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    },
    {
      to: '/payments',
      title: 'الدفعات والخصومات',
      subtitle: 'دفعات تحت الحساب والتسويات',
      badge: `${data.payments.length} حركة`,
      icon: CreditCard,
      iconWrap: 'bg-emerald-50 text-emerald-700',
      badgeCls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    },
    {
      to: '/dashboard',
      title: 'التقارير والإحصائيات',
      subtitle: 'الرسم البياني والأرباح',
      badge: formatMonthLabel(latestMonth),
      icon: BarChart3,
      iconWrap: 'bg-amber-50 text-amber-700',
      badgeCls: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    {
      to: '/settings',
      title: 'الإعدادات والبيانات',
      subtitle: 'الشركة والسيارات والخامات',
      badge: `${data.trucks.length} سيارة`,
      icon: Settings,
      iconWrap: 'bg-slate-100 text-slate-700',
      badgeCls: 'bg-slate-100 text-slate-700 border-slate-200',
    },
  ]

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Compact KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 sm:p-4">
          <div className="text-[11px] sm:text-xs font-semibold text-slate-500">
            مبيعات الشهر ({formatMonthLabel(latestMonth)})
          </div>
          <div className="text-base sm:text-xl font-extrabold text-brand-900 tabular-nums mt-1">
            {formatMoney(monthStats.sales)}
            <span className="text-[11px] font-semibold text-slate-400 mr-1">ج.م</span>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 sm:p-4">
          <div className="text-[11px] sm:text-xs font-semibold text-slate-500">صافي الربح</div>
          <div className="text-base sm:text-xl font-extrabold text-emerald-700 tabular-nums mt-1">
            {formatMoney(monthStats.profit)}
            <span className="text-[11px] font-semibold text-slate-400 mr-1">ج.م</span>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 sm:p-4">
          <div className="text-[11px] sm:text-xs font-semibold text-slate-500">
            مستحق على العملاء
          </div>
          <div className="text-base sm:text-xl font-extrabold text-brand-900 tabular-nums mt-1">
            {formatMoney(totalCustomersDue)}
            <span className="text-[11px] font-semibold text-slate-400 mr-1">ج.م</span>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 sm:p-4">
          <div className="text-[11px] sm:text-xs font-semibold text-slate-500">
            مستحق للموردين
          </div>
          <div className="text-base sm:text-xl font-extrabold text-rose-700 tabular-nums mt-1">
            {formatMoney(totalSuppliersDue)}
            <span className="text-[11px] font-semibold text-slate-400 mr-1">ج.م</span>
          </div>
        </div>
      </div>

      {/* Main Icon Grid */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900">القائمة الرئيسية</h2>
          <span className="text-xs text-slate-500">اختر القسم المطلوب</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-5">
          {tiles.map((tile) => {
            const Icon = tile.icon
            return (
              <Link
                key={tile.to}
                to={tile.to}
                className="group rounded-2xl bg-white border border-slate-200 shadow-sm p-4 sm:p-6 flex flex-col items-center text-center transition-all hover:-translate-y-0.5 hover:shadow-md hover:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <div
                  className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center mb-3 sm:mb-4 transition-transform group-hover:scale-105 ${tile.iconWrap}`}
                >
                  <Icon className="w-7 h-7 sm:w-8 sm:h-8" />
                </div>
                <h3 className="text-sm sm:text-lg font-extrabold text-slate-900 group-hover:text-brand-900 leading-snug">
                  {tile.title}
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-1 leading-relaxed">
                  {tile.subtitle}
                </p>
                <span
                  className={`mt-3 inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold border ${tile.badgeCls}`}
                >
                  {tile.badge}
                </span>
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}
