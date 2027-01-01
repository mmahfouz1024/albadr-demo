import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './data/auth'
import { StoreProvider, useStore } from './data/store'
import { Layout } from './components/Layout'
import { AppShellSkeleton, BrandSplash } from './components/AppLoader'
import { UpdateBanner } from './components/UpdateBanner'
import { Login } from './pages/Login'
import { Home } from './pages/Home'
import { TruckStatements } from './pages/TruckStatements'
import { Dashboard } from './pages/Dashboard'
import { Trips } from './pages/Trips'
import { Parties } from './pages/Parties'
import { Statement } from './pages/Statement'
import { Payments } from './pages/Payments'
import { Settings } from './pages/Settings'
import { Database } from './pages/Database'
import { Crushers } from './pages/Crushers'

function AppShell() {
  const { loading } = useStore()
  if (loading) {
    return <AppShellSkeleton />
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Navigate to="/truck-statements" replace />} />
        <Route path="/home" element={<Home />} />
        <Route path="/truck-statements" element={<TruckStatements />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/trips" element={<Trips />} />
        <Route path="/parties" element={<Parties />} />
        <Route path="/statement" element={<Statement key="companies" mode="companies" />} />
        <Route path="/warehouses" element={<Statement key="warehouses" mode="warehouses" />} />
        <Route path="/payments" element={<Payments />} />
        <Route path="/crushers" element={<Crushers />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/database" element={<Database />} />
        <Route path="*" element={<Navigate to="/truck-statements" replace />} />
      </Routes>
    </Layout>
  )
}

function AuthGate() {
  const { user, loading } = useAuth()

  if (loading) {
    return <BrandSplash />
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
      <UpdateBanner />
    </AuthProvider>
  )
}
