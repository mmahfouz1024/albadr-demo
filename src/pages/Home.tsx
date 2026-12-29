import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, FileSpreadsheet, Plus, Sparkles } from 'lucide-react'
import { useStore } from '../data/store'
import { calcPartyBalance, getMonthTotals } from '../lib/calc'
import { formatMoney, formatMonthLabel, getLatestMonth } from '../lib/format'
import {
  PartiesAppIcon,
  PaymentsAppIcon,
  ReportsAppIcon,
  SettingsAppIcon,
  StatementAppIcon,
  TripsAppIcon,
} from '../components/AppIcons'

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
      subtitle: 'تسجيل وبحث النقلات وحساب الربح',
      badge: `${data.trips.length} نقلة`,
      icon: TripsAppIcon,
      gradient: 'bg-gradient-to-br from-blue-500 via-blue-600 to-indigo-700 shadow-blue-600/30',
      topBar: 'from-blue-400 via-blue-600 to-indigo-600',
      ambient: 'bg-blue-400',
      badgeCls: 'bg-blue-50 text-blue-800 border-blue-200/80',
      arrowCls: 'text-blue-600',
    },
    {
      to: '/statement',
      title: 'كشف الحساب',
      subtitle: 'كشف تفصيلي أو مدين/دائن للطباعة',
      badge: 'طباعة وواتساب',
      icon: StatementAppIcon,
      gradient: 'bg-gradient-to-br from-indigo-600 via-brand-900 to-violet-800 shadow-indigo-700/30',
      topBar: 'from-indigo-500 via-brand-800 to-violet-600',
      ambient: 'bg-indigo-400',
      badgeCls: 'bg-indigo-50 text-brand-900 border-indigo-200/80',
      arrowCls: 'text-indigo-700',
    },
    {
      to: '/parties',
      title: 'العملاء والموردين',
      subtitle: 'الأرصدة وحسابات الشركات والمحاجر',
      badge: `${customers.length} عملاء • ${suppliers.length} موردين`,
      icon: PartiesAppIcon,
      gradient: 'bg-gradient-to-br from-teal-500 via-cyan-600 to-sky-700 shadow-cyan-600/30',
      topBar: 'from-teal-400 via-cyan-500 to-sky-600',
      ambient: 'bg-cyan-400',
      badgeCls: 'bg-cyan-50 text-cyan-800 border-cyan-200/80',
      arrowCls: 'text-cyan-700',
    },
    {
      to: '/payments',
      title: 'الدفعات والخصومات',
      subtitle: 'دفعات تحت الحساب والتسويات المالية',
      badge: `${data.payments.length} حركة`,
      icon: PaymentsAppIcon,
      gradient: 'bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 shadow-emerald-600/30',
      topBar: 'from-emerald-400 via-emerald-500 to-teal-600',
      ambient: 'bg-emerald-400',
      badgeCls: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
      arrowCls: 'text-emerald-700',
    },
    {
      to: '/dashboard',
      title: 'التقارير والإحصائيات',
      subtitle: 'الرسم البياني ومؤشرات الأرباح',
      badge: formatMonthLabel(latestMonth),
      icon: ReportsAppIcon,
      gradient: 'bg-gradient-to-br from-amber-500 via-orange-500 to-rose-600 shadow-amber-500/30',
      topBar: 'from-amber-400 via-orange-500 to-rose-500',
      ambient: 'bg-amber-400',
      badgeCls: 'bg-amber-50 text-amber-800 border-amber-200/80',
      arrowCls: 'text-orange-600',
    },
    {
      to: '/settings',
      title: 'الإعدادات والبيانات',
      subtitle: 'الشركة والسيارات وأنواع الخامات',
      badge: `${data.trucks.length} سيارة`,
      icon: SettingsAppIcon,
      gradient: 'bg-gradient-to-br from-slate-600 via-slate-700 to-slate-900 shadow-slate-700/30',
      topBar: 'from-slate-500 via-slate-600 to-slate-800',
      ambient: 'bg-slate-400',
      badgeCls: 'bg-slate-100 text-slate-700 border-slate-200/80',
      arrowCls: 'text-slate-600',
    },
  ]

  return (
    <div className="space-y-5 sm:space-y-7">
      {/* Executive Hero + Frosted KPI Strip */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-bl from-brand-950 via-brand-900 to-blue-800 text-white p-4 sm:p-6 shadow-lg">
        {/* Decorative ambient glow circles */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -left-16 w-56 h-56 rounded-full bg-blue-400/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 right-10 w-64 h-64 rounded-full bg-amber-400/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)',
            backgroundSize: '20px 20px',
          }}
        />

        <div className="relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight">
                  نظام إدارة التوريدات والنقل
                </h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/15 border border-white/20 text-blue-50">
                  <Sparkles className="w-3 h-3 text-amber-300" />
                  {formatMonthLabel(latestMonth)}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-blue-100/85 mt-1">
                ملخص مالي فوري ووصول سريع لكل أقسام الحسابات والنقلات
              </p>
            </div>

            <div className="hidden sm:inline-flex items-center gap-2 shrink-0">
              <Link
                to="/trips"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-brand-900 hover:bg-blue-50 text-xs font-extrabold shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>نقلة جديدة</span>
              </Link>
              <Link
                to="/statement"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-bold transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>كشف حساب</span>
              </Link>
            </div>
          </div>

          {/* 4 Frosted KPI Mini-Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 mt-4 sm:mt-5">
            <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 p-3 sm:p-3.5">
              <div className="text-[11px] sm:text-xs font-medium text-blue-100/80">
                مبيعات الشهر
              </div>
              <div className="text-base sm:text-xl font-extrabold text-white tabular-nums mt-1">
                {formatMoney(monthStats.sales)}
                <span className="text-[10px] sm:text-[11px] font-semibold text-blue-200 mr-1">
                  ج.م
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 p-3 sm:p-3.5">
              <div className="text-[11px] sm:text-xs font-medium text-blue-100/80">
                صافي الربح
              </div>
              <div className="text-base sm:text-xl font-extrabold text-emerald-300 tabular-nums mt-1">
                {formatMoney(monthStats.profit)}
                <span className="text-[10px] sm:text-[11px] font-semibold text-emerald-200/80 mr-1">
                  ج.م
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 p-3 sm:p-3.5">
              <div className="text-[11px] sm:text-xs font-medium text-blue-100/80">
                مستحق على العملاء
              </div>
              <div className="text-base sm:text-xl font-extrabold text-sky-200 tabular-nums mt-1">
                {formatMoney(totalCustomersDue)}
                <span className="text-[10px] sm:text-[11px] font-semibold text-sky-200/75 mr-1">
                  ج.م
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 p-3 sm:p-3.5">
              <div className="text-[11px] sm:text-xs font-medium text-blue-100/80">
                مستحق للموردين
              </div>
              <div className="text-base sm:text-xl font-extrabold text-rose-200 tabular-nums mt-1">
                {formatMoney(totalSuppliersDue)}
                <span className="text-[10px] sm:text-[11px] font-semibold text-rose-200/75 mr-1">
                  ج.م
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Glossy Icon Grid */}
      <section>
        <div className="mb-3.5 flex items-center justify-between px-0.5">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">أقسام النظام</h3>
            <p className="text-[11px] sm:text-xs text-slate-500">
              اضغط على أي أيقونة للدخول مباشرة
            </p>
          </div>
          <span className="text-[11px] font-semibold text-slate-500 bg-white border border-slate-200 px-2.5 py-1 rounded-full">
            6 أقسام
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-5">
          {tiles.map((tile) => {
            const Icon = tile.icon
            return (
              <Link
                key={tile.to}
                to={tile.to}
                className="group relative overflow-hidden rounded-3xl bg-white border border-slate-200/80 p-4 sm:p-6 flex flex-col items-center text-center shadow-[0_2px_14px_-4px_rgba(15,23,42,0.08)] hover:shadow-[0_16px_32px_-12px_rgba(30,58,138,0.22)] hover:-translate-y-1 hover:border-slate-300 transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                {/* Top colored accent bar */}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-l ${tile.topBar} opacity-85 group-hover:opacity-100 transition-opacity`}
                />

                {/* Ambient soft glow */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute -top-10 -left-10 w-28 h-28 rounded-full blur-2xl ${tile.ambient} opacity-20 group-hover:opacity-40 transition-opacity duration-300`}
                />

                {/* Glossy gradient squircle icon container */}
                <div
                  className={`relative w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-[22px] flex items-center justify-center mb-3.5 sm:mb-4 shadow-lg ring-1 ring-white/30 transition-all duration-300 group-hover:scale-105 group-hover:-rotate-2 ${tile.gradient}`}
                >
                  {/* Glossy sheen highlight */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-2 top-1 h-5 rounded-full bg-white/25 blur-[2px]"
                  />
                  <Icon className="relative z-10 w-9 h-9 sm:w-10 sm:h-10 drop-shadow-sm" />
                </div>

                <h4 className="relative text-sm sm:text-lg font-extrabold text-slate-900 group-hover:text-brand-900 leading-snug">
                  {tile.title}
                </h4>
                <p className="relative text-[11px] sm:text-xs text-slate-500 mt-1 leading-relaxed">
                  {tile.subtitle}
                </p>

                <div className="relative mt-auto pt-3 w-full flex items-center justify-center gap-1.5">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold border ${tile.badgeCls}`}
                  >
                    {tile.badge}
                  </span>
                  <ChevronLeft
                    className={`w-4 h-4 shrink-0 transition-transform duration-300 group-hover:-translate-x-1 ${tile.arrowCls}`}
                  />
                </div>
              </Link>
            )
          })}
        </div>
      </section>
    </div>
  )
}
