import React, { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  Building2,
  CreditCard,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  Settings,
  Truck,
  Users,
  X,
} from 'lucide-react'
import { useStore } from '../data/store'

interface NavItem {
  to: string
  label: string
  icon: React.ComponentType<{ className?: string }>
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'لوحة التحكم', icon: LayoutDashboard },
  { to: '/trips', label: 'النقلات', icon: Truck },
  { to: '/parties', label: 'العملاء والموردين', icon: Users },
  { to: '/statement', label: 'كشف الحساب', icon: FileSpreadsheet },
  { to: '/payments', label: 'الدفعات', icon: CreditCard },
  { to: '/settings', label: 'الإعدادات', icon: Settings },
]

export function Layout({ children }: { children: React.ReactNode }) {
  const { data } = useStore()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const location = useLocation()

  const currentNav = NAV_ITEMS.find((n) =>
    n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to),
  )

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Demo Banner */}
      <div className="no-print bg-amber-100 border-b border-amber-300 text-amber-900 text-center text-xs sm:text-sm font-semibold py-1.5 px-3">
        نسخة تجريبية للعرض – البيانات تجريبية وتُحفظ داخل المتصفح فقط
      </div>

      {/* Mobile Header */}
      <header className="no-print lg:hidden sticky top-0 z-30 bg-brand-900 text-white shadow-sm px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm truncate">{data.company.name}</div>
            <div className="text-[11px] text-blue-100 truncate">
              {currentNav?.label ?? 'النظام التجريبي'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="p-2 rounded-lg hover:bg-white/10 transition-colors"
          aria-label="فتح القائمة"
        >
          <Menu className="w-5 h-5" />
        </button>
      </header>

      {/* Mobile Drawer Overlay */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] bg-brand-900 text-white flex flex-col h-full shadow-xl">
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-sm truncate">{data.company.name}</div>
                  <div className="text-[11px] text-blue-200 truncate">{data.company.owner}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10"
                aria-label="إغلاق القائمة"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  onClick={() => setDrawerOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-white text-brand-900 shadow-sm'
                        : 'text-blue-100 hover:bg-white/10 hover:text-white'
                    }`
                  }
                >
                  <Icon className="w-4.5 h-4.5 shrink-0" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
            <div className="p-4 border-t border-white/10 text-[11px] text-blue-200 leading-relaxed">
              <div>ت: {data.company.phones}</div>
            </div>
          </aside>
        </div>
      )}

      {/* Body with Desktop Sidebar */}
      <div className="flex-1 flex min-w-0">
        <aside className="no-print hidden lg:flex lg:flex-col w-64 shrink-0 bg-brand-900 text-white shadow-lg">
          <div className="p-5 border-b border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Building2 className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h1 className="font-bold text-base leading-tight truncate">
                  {data.company.name}
                </h1>
                <p className="text-xs text-blue-200 mt-0.5 truncate">{data.company.owner}</p>
              </div>
            </div>
          </div>

          <nav className="flex-1 p-3 space-y-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-white text-brand-900 shadow-sm'
                      : 'text-blue-100 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="p-4 m-3 rounded-xl bg-white/10 text-xs text-blue-100 space-y-1">
            <div className="font-semibold text-white">أرقام التواصل</div>
            <div className="tabular-nums leading-relaxed" dir="ltr">
              {data.company.phones}
            </div>
          </div>
        </aside>

        <main className="flex-1 min-w-0 p-3 sm:p-5 lg:p-6 print-container">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  )
}
