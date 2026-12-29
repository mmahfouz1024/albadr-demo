import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { StoreProvider } from './data/store'
import { Layout } from './components/Layout'
import { Home } from './pages/Home'
import { Dashboard } from './pages/Dashboard'
import { Trips } from './pages/Trips'
import { Parties } from './pages/Parties'
import { Statement } from './pages/Statement'
import { Payments } from './pages/Payments'
import { Settings } from './pages/Settings'

export default function App() {
  return (
    <StoreProvider>
      <HashRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/trips" element={<Trips />} />
            <Route path="/parties" element={<Parties />} />
            <Route path="/statement" element={<Statement />} />
            <Route path="/payments" element={<Payments />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </HashRouter>
    </StoreProvider>
  )
}
