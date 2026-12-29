import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Loader2, LogOut, ShieldAlert } from 'lucide-react'
import { AuthProvider, useAuth } from './data/auth'
import { StoreProvider, useStore } from './data/store'
import { Layout } from './components/Layout'
import { Login } from './pages/Login'
import { Home } from './pages/Home'
import { TruckStatements } from './pages/TruckStatements'
import { Dashboard } from './pages/Dashboard'
import { Trips } from './pages/Trips'
import { Parties } from './pages/Parties'
import { Statement } from './pages/Statement'
import { Payments } from './pages/Payments'
import { Settings } from './pages/Settings'

function AppShell() {
  const { loading } = useStore()
  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-3 text-brand-900">
        <Loader2 className="w-9 h-9 animate-spin" />
        <p className="text-sm font-bold">جاري تحميل البيانات من قاعدة البيانات...</p>
      </div>
    )
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/truck-statements" element={<TruckStatements />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/trips" element={<Trips />} />
        <Route path="/parties" element={<Parties />} />
        <Route path="/statement" element={<Statement />} />
        <Route path="/payments" element={<Payments />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}

function AuthGate() {
  const { user, profile, loading, signOut } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-bl from-brand-950 via-brand-900 to-blue-800 text-white gap-3">
        <Loader2 className="w-9 h-9 animate-spin" />
        <p className="text-sm font-bold">جاري التحقق من الجلسة...</p>
      </div>
    )
  }

  if (!user) {
    return <Login />
  }

  if (!profile || !profile.isActive) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4" dir="rtl">
        <div className="max-w-md w-full bg-white rounded-3xl border border-rose-200 shadow-lg p-6 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="text-lg font-extrabold text-slate-900">حساب غير مصرح له</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            تم تسجيل الدخول بالبريد <span className="font-bold">{user.email}</span> لكنه غير مفعّل
            داخل قائمة المستخدمين المصرح لهم.
          </p>
          <button
            type="button"
            onClick={() => signOut()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-900 text-white text-sm font-bold hover:bg-brand-800"
          >
            <LogOut className="w-4 h-4" />
            تسجيل الخروج
          </button>
        </div>
      </div>
    )
  }

  return (
    <StoreProvider>
      <HashRouter>
        <AppShell />
      </HashRouter>
    </StoreProvider>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  )
}
