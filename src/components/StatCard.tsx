import React from 'react'

interface StatCardProps {
  label: string
  value: string
  sublabel?: string
  icon: React.ComponentType<{ className?: string }>
  accent?: 'blue' | 'emerald' | 'amber' | 'rose' | 'slate'
}

const ACCENT_MAP: Record<NonNullable<StatCardProps['accent']>, { bg: string; icon: string; val: string }> = {
  blue: { bg: 'bg-blue-50', icon: 'text-brand-900', val: 'text-brand-900' },
  emerald: { bg: 'bg-emerald-50', icon: 'text-emerald-700', val: 'text-emerald-800' },
  amber: { bg: 'bg-amber-50', icon: 'text-amber-700', val: 'text-amber-900' },
  rose: { bg: 'bg-rose-50', icon: 'text-rose-700', val: 'text-rose-800' },
  slate: { bg: 'bg-slate-100', icon: 'text-slate-700', val: 'text-slate-900' },
}

export function StatCard({ label, value, sublabel, icon: Icon, accent = 'blue' }: StatCardProps) {
  const styles = ACCENT_MAP[accent]
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs sm:text-sm font-medium text-slate-500">{label}</p>
        <p className={`text-lg sm:text-2xl font-extrabold tabular-nums mt-1 ${styles.val}`}>
          {value}
        </p>
        {sublabel && <p className="text-[11px] text-slate-400 mt-1">{sublabel}</p>}
      </div>
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${styles.bg}`}>
        <Icon className={`w-5 h-5 ${styles.icon}`} />
      </div>
    </div>
  )
}
