import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { AppProvider } from './context/AppContext'
import { HomePage } from './pages/Home'
import { ImportPage } from './pages/ImportPage'
import { PortfolioPage } from './pages/Portfolio'
import { SettingsPage } from './pages/Settings'
import { NewTransactionPage, TransactionsPage } from './pages/Transactions'

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || '/'}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="transactions" element={<TransactionsPage />} />
            <Route path="transactions/new" element={<NewTransactionPage />} />
            <Route path="import" element={<ImportPage />} />
            <Route path="portfolio" element={<PortfolioPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppProvider>
  )
}
