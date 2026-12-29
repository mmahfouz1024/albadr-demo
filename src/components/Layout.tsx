import React from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
  BarChart3,
  Building2,
  CreditCard,
  FileSpreadsheet,
  LayoutGrid,
  Settings,
  Truck,
  Users,
} from 'lucide-react'
import { useStore } from '../data/store'

interface NavItem {
  to: string
  label: string
  icon: React.ComponentType<{ className?: string }>
}

const QUICK_ITEMS: NavItem[] = [
  { to: '/trips', label: 'النقلات والبونات', icon: Truck },
  { to: '/statement', label: 'كشف الحساب', icon: FileSpreadsheet },
  { to: '/parties', label: 'العملاء والموردين', icon: Users },
  { to: '/payments', label: 'الدفعات والخصومات', icon: CreditCard },
  { to: '/dashboard', label: 'التقارير والإحصائيات', icon: BarChart3 },
  { to: '/settings', label: 'الإعدادات والبيانات', icon: Settings },
]

export function Layout({ children }: { children: React.ReactNode }) {
  const { data } = useStore()
  const location = useLocation()
  const isHome = location.pathname === '/'

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Demo Banner */}
      <div className="no-print bg-amber-100 border-b border-amber-300 text-amber-900 text-center text-xs sm:text-sm font-semibold py-1.5 px-3">
        نسخة تجريبية للعرض – البيانات تجريبية وتُحفظ داخل المتصفح فقط
      </div>

      {/* Clean Sticky Navy Top Bar (No Sidebar) */}
      <header className="no-print sticky top-0 z-30 bg-gradient-to-l from-brand-950 via-brand-900 to-brand-800 text-white shadow-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 py-3 flex items-center justify-between gap-3">
          {/* Right side: Brand Logo */}
          <Link to="/" className="flex items-center gap-2.5 min-w-0 group">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/15 group-hover:bg-white/25 ring-1 ring-white/20 shadow-inner flex items-center justify-center shrink-0 transition-colors">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-extrabold text-sm sm:text-base leading-tight truncate">
                {data.company.name}
              </h1>
              <p className="text-[11px] text-blue-200 truncate">{data.company.owner}</p>
            </div>
          </Link>

          {/* Left side: Phones on Home, Quick Icons + الرئيسية on inner pages */}
          {isHome ? (
            <div className="hidden sm:block text-xs text-blue-100 tabular-nums shrink-0" dir="ltr">
              {data.company.phones}
            </div>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <nav
                className="hidden md:flex items-center gap-1"
                aria-label="تنقل سريع بالأيقونات"
              >
                {QUICK_ITEMS.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    title={label}
                    aria-label={label}
                    className={({ isActive }) =>
                      `p-2 rounded-lg transition-colors ${
                        isActive
                          ? 'bg-white/25 text-white'
                          : 'text-blue-200 hover:bg-white/10 hover:text-white'
                      }`
                    }
                  >
                    <Icon className="w-5 h-5" />
                  </NavLink>
                ))}
              </nav>

              <Link
                to="/"
                className="inline-flex items-center gap-1.5 bg-white text-brand-900 hover:bg-blue-50 font-bold px-3 py-1.5 rounded-xl text-xs sm:text-sm shadow-sm transition-colors"
              >
                <LayoutGrid className="w-4 h-4 shrink-0" />
                <span>الرئيسية</span>
              </Link>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-3 sm:p-5 lg:p-6 print-container">
        <div className="max-w-7xl mx-auto">{children}</div>
      </main>
    </div>
  )
}
