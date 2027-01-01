import React from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
  AlertTriangle,
  BarChart3,
  ClipboardList,
  CreditCard,
  Database,
  FileSpreadsheet,
  LayoutGrid,
  LogOut,
  Mountain,
  RefreshCw,
  Settings,
  Truck,
  Users,
  Warehouse,
  X,
} from 'lucide-react'
import { AlBadrLogo } from './AlBadrLogo'
import { useAuth } from '../data/auth'
import { useStore } from '../data/store'

interface NavItem {
  to: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  adminOnly?: boolean
}

const QUICK_ITEMS: NavItem[] = [
  { to: '/truck-statements', label: 'أصحاب العجل', icon: Truck },
  { to: '/crushers', label: 'الكسّارات', icon: Mountain },
  { to: '/trips', label: 'النقلات', icon: ClipboardList },
  { to: '/statement', label: 'كشف الحساب', icon: FileSpreadsheet },
  { to: '/warehouses', label: 'المخازن', icon: Warehouse },
  { to: '/parties', label: 'الجهات', icon: Users },
  { to: '/payments', label: 'الدفعات', icon: CreditCard },
  { to: '/dashboard', label: 'التقارير', icon: BarChart3 },
  { to: '/settings', label: 'الإعدادات', icon: Settings },
  { to: '/database', label: 'قاعدة البيانات', icon: Database, adminOnly: true },
]

export function Layout({ children }: { children: React.ReactNode }) {
  const { data, syncing, error, clearError, refreshAll } = useStore()
  const { profile, signOut } = useAuth()
  const location = useLocation()
  const isHome = location.pathname === '/home'

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Clean Sticky Navy Gradient Top Bar */}
      <header className="no-print sticky top-0 z-30 bg-gradient-to-l from-brand-950 via-brand-900 to-brand-800 text-white shadow-md border-b border-white/10 overflow-hidden">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-3 sm:py-3.5 flex items-center justify-between gap-3 sm:gap-4">
          {/* Right side: Brand Logo */}
          <Link to="/home" className="flex items-center gap-3 min-w-0 group">
            <div className="w-11 h-10 sm:w-12 sm:h-11 rounded-xl bg-white/10 group-hover:bg-white/20 ring-1 ring-white/25 shadow-inner flex items-center justify-center shrink-0 transition-colors">
              <AlBadrLogo variant="light" className="w-8 h-6 sm:w-9 sm:h-7" />
            </div>
            <div className="min-w-0">
              <h1 className="font-extrabold text-base sm:text-lg leading-tight truncate">
                {data.company.name}
              </h1>
              <p className="text-xs text-blue-200 truncate mt-0.5">
                {profile?.fullName ?? data.company.owner}
              </p>
            </div>
          </Link>

          {/* Left side: Quick nav + Refresh + Settings + Home + Logout */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!isHome && (
              <nav
                className="hidden lg:flex items-center gap-1.5 ml-2"
                aria-label="تنقل سريع بالأيقونات"
              >
                {QUICK_ITEMS.filter((item) => !item.adminOnly || profile?.role === 'admin').map(
                  ({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    title={label}
                    aria-label={label}
                    className={({ isActive }) =>
                      `flex flex-col items-center justify-center gap-1.5 px-3 py-2 rounded-xl transition-colors ${
                        isActive
                          ? 'bg-white/20 text-white shadow-inner'
                          : 'text-blue-200 hover:bg-white/10 hover:text-white'
                      }`
                    }
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span className="text-xs font-bold leading-tight whitespace-nowrap">
                      {label}
                    </span>
                  </NavLink>
                ))}
              </nav>
            )}

            <button
              type="button"
              onClick={() => refreshAll()}
              disabled={syncing}
              title="تحديث البيانات من قاعدة البيانات"
              aria-label="تحديث البيانات"
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-blue-100 hover:text-white transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-5 h-5 ${syncing ? 'animate-spin' : ''}`} />
            </button>

            {isHome && (
              <>
                {profile?.role === 'admin' && (
                  <Link
                    to="/database"
                    title="إدارة قاعدة البيانات"
                    aria-label="إدارة قاعدة البيانات"
                    className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-blue-100 hover:text-white transition-colors"
                  >
                    <Database className="w-5 h-5" />
                  </Link>
                )}
                <Link
                  to="/settings"
                  title="الإعدادات"
                  aria-label="الإعدادات"
                  className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-blue-100 hover:text-white transition-colors"
                >
                  <Settings className="w-5 h-5" />
                </Link>
              </>
            )}

            {!isHome && (
              <Link
                to="/home"
                className="inline-flex items-center gap-1.5 bg-white text-brand-900 hover:bg-blue-50 font-bold px-4 py-2 rounded-xl text-xs sm:text-sm shadow-sm transition-colors"
              >
                <LayoutGrid className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                <span>الرئيسية</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => signOut()}
              title="تسجيل الخروج"
              aria-label="تسجيل الخروج"
              className="inline-flex items-center gap-1.5 p-2.5 sm:px-3.5 sm:py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-300/25 text-rose-100 hover:text-white text-xs sm:text-sm font-bold transition-colors"
            >
              <LogOut className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span className="hidden sm:inline">خروج</span>
            </button>
          </div>
        </div>
        {syncing && (
          <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-white/10 overflow-hidden">
            <div className="w-1/3 h-full bg-gradient-to-l from-sky-300 via-white to-blue-300 animate-albadr-bar" />
          </div>
        )}
      </header>

      {/* Error Banner */}
      {error && (
        <div className="no-print max-w-7xl w-full mx-auto px-3 sm:px-5 pt-3">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-4 py-2.5 text-sm font-semibold">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={clearError}
              className="p-1 rounded hover:bg-rose-100"
              aria-label="إغلاق الرسالة"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-3 sm:p-5 lg:p-6 print-container">
        <div key={location.pathname} className="max-w-7xl mx-auto animate-page-enter">
          {children}
        </div>
      </main>
    </div>
  )
}
