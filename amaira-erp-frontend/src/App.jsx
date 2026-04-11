// ✅ FINAL: App.jsx
// Adds errorElement on every route → no blank crash screen on any page error

import { useEffect }     from 'react'
import { createBrowserRouter, RouterProvider, Navigate } from 'react-router-dom'
import { Toaster }       from 'react-hot-toast'
import { AuthProvider, useAuth } from './context/AuthContext'
import AppLayout         from './components/layout/AppLayout'
import { RouteErrorFallback } from './components/ErrorBoundary'

// Direct imports — no React.lazy, no Suspense suspension on tab clicks
import LoginPage         from './pages/auth/LoginPage'
import DashboardPage     from './pages/dashboard/DashboardPage'
import SalesPage         from './pages/sales/SalesPage'
import NewSalePage       from './pages/sales/NewSalePage'
import ProductsPage      from './pages/products/ProductsPage'
import StockPage         from './pages/stock/StockPage'
import TransfersPage     from './pages/transfers/TransfersPage'
import ReturnPage        from './pages/returns/ReturnPage'
import ReportsPage       from './pages/reports/ReportsPage'
import GSTPage           from './pages/gst/GSTPage'
import ExpensesPage      from './pages/expenses/ExpensesPage'
import OffersPage        from './pages/offers/OffersPage'
import UsersPage         from './pages/users/UsersPage'
import AppConfigPage     from './pages/appconfig/AppConfigPage'
import MyProfilePage     from './pages/profile/MyProfilePage'

function FullPageLoader() {
  return (
    <div className="min-h-screen bg-surface-dim flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="w-10 h-10 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
        <p className="text-on-surface-variant text-sm">Loading Amaira ERP...</p>
      </div>
    </div>
  )
}

function ProtectedLayout() {
  const { user, loading } = useAuth()
  const wasLoggedOut = sessionStorage.getItem('loggedOut') === '1'

  useEffect(() => {
    const setMeta = (name, content) => {
      let el = document.querySelector(`meta[http-equiv="${name}"]`)
      if (!el) { el = document.createElement('meta'); el.setAttribute('http-equiv', name); document.head.appendChild(el) }
      el.setAttribute('content', content)
    }
    setMeta('Cache-Control', 'no-cache, no-store, must-revalidate')
    setMeta('Pragma',        'no-cache')
    setMeta('Expires',       '0')
  }, [])

  if (loading)               return <FullPageLoader />
  if (wasLoggedOut && !user) return <Navigate to="/login" replace />
  if (!user)                 return <Navigate to="/login" replace />
  return <AppLayout />
}

function PublicLayout({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <FullPageLoader />
  const wasLoggedOut = sessionStorage.getItem('loggedOut') === '1'
  if (user && !wasLoggedOut) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

// Helper — every protected child route gets errorElement automatically
const route = (path, element) => ({ path, element, errorElement: <RouteErrorFallback /> })

const router = createBrowserRouter([
  {
    path:         '/login',
    element:      <PublicLayout><LoginPage /></PublicLayout>,
    errorElement: <RouteErrorFallback />,
  },
  {
    path:         '/',
    element:      <ProtectedLayout />,
    errorElement: <RouteErrorFallback />,
    children: [
      { index: true,                   element: <Navigate to="/dashboard" replace /> },
      route('dashboard',  <DashboardPage />),
      route('sales',      <SalesPage />),
      route('sales/new',  <NewSalePage />),
      route('products',   <ProductsPage />),
      route('catalog',    <ProductsPage />),   // alias
      route('stock',      <StockPage />),
      route('transfers',  <TransfersPage />),
      route('returns',    <ReturnPage />),
      route('reports',    <ReportsPage />),
      route('gst',        <GSTPage />),
      route('expenses',   <ExpensesPage />),
      route('offers',     <OffersPage />),
      route('users',      <UsersPage />),
      route('app-config', <AppConfigPage />),
      route('my-profile', <MyProfilePage />),
      { path: '*',                     element: <Navigate to="/dashboard" replace /> },
    ],
  },
])

export default function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3500,
          style: {
            background: '#091328', color: '#dee5ff',
            border: '1px solid rgba(64,72,93,0.3)',
            fontSize: '13px', fontFamily: 'Inter, sans-serif',
          },
          success: { iconTheme: { primary: '#96f8ff', secondary: '#091328' } },
          error:   { iconTheme: { primary: '#ff716c', secondary: '#091328' } },
        }}
      />
    </AuthProvider>
  )
}
