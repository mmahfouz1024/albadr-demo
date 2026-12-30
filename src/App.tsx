import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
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
  const { user, loading } = useAuth()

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
