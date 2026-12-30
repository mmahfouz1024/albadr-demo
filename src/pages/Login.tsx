import React, { useState } from 'react'
import { Lock, LogIn, ShieldCheck, User } from 'lucide-react'
import { AlBadrLogo } from '../components/AlBadrLogo'
import { useAuth } from '../data/auth'

export function Login() {
  const { signIn } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    const res = await signIn(username, password)
    if (res.error) setError(res.error)
    setSubmitting(false)
  }

  return (
    <div
      dir="rtl"
      className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-bl from-brand-950 via-brand-900 to-blue-800 relative overflow-hidden"
    >
      {/* Decorative glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-80 h-80 rounded-full bg-blue-400/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-8 w-80 h-80 rounded-full bg-amber-400/15 blur-3xl"
      />

      <div className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl border border-white/20 overflow-hidden">
        {/* Card Header */}
        <div className="bg-gradient-to-l from-brand-950 via-brand-900 to-brand-800 text-white px-6 py-7 text-center">
          <div className="h-16 px-3.5 mx-auto rounded-2xl bg-white/10 ring-1 ring-white/25 shadow-inner flex items-center justify-center mb-3.5 w-fit">
            <AlBadrLogo variant="light" className="w-12 h-9" />
          </div>
          <h1 className="text-xl font-extrabold">شركة البدر للتوريدات</h1>
          <p className="text-xs text-blue-100/90 mt-1">
            نظام إدارة النقلات وحسابات أصحاب العجل والشركات
          </p>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold px-3.5 py-2.5">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">اسم المستخدم</label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
              <input
                type="text"
                required
                autoComplete="username"
                dir="ltr"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="w-full border border-slate-300 rounded-xl pr-10 pl-3 py-2.5 text-sm text-left focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">كلمة المرور</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
              <input
                type="password"
                required
                autoComplete="current-password"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••"
                className="w-full border border-slate-300 rounded-xl pr-10 pl-3 py-2.5 text-sm text-left focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-brand-900 hover:bg-brand-800 disabled:opacity-60 text-white text-sm font-extrabold shadow-md transition-colors"
          >
            <LogIn className="w-4 h-4" />
            <span>{submitting ? 'جاري تسجيل الدخول...' : 'تسجيل الدخول'}</span>
          </button>

          <div className="pt-2 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>اتصال محمي بقاعدة بيانات Supabase PostgreSQL</span>
          </div>
        </form>
      </div>
    </div>
  )
}
