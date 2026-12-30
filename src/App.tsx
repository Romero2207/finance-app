import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { CloudSync } from './components/CloudSync'
import { Layout } from './components/Layout'
import { UpdateModal } from './components/UpdateModal'
import { AppProvider } from './context/AppContext'
import { AuthProvider } from './context/AuthContext'
import { AuthPage } from './pages/AuthPage'
import { HomePage } from './pages/Home'
import { ImportPage } from './pages/ImportPage'
import { PortfolioPage } from './pages/Portfolio'
import { SettingsPage } from './pages/Settings'
import { TotalsPage } from './pages/TotalsPage'
import { NewTransactionPage, TransactionsPage } from './pages/Transactions'

export default function App() {
  return (
    <AuthProvider>
      <AppProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || '/'}>
          <CloudSync />
          <UpdateModal />
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="transactions" element={<TransactionsPage />} />
              <Route path="transactions/new" element={<NewTransactionPage />} />
              <Route path="import" element={<ImportPage />} />
              <Route path="totals" element={<TotalsPage />} />
              <Route path="portfolio" element={<PortfolioPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="auth" element={<AuthPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </AuthProvider>
  )
}
