// ✅ FIXED: App.jsx
//
// ROOT CAUSE of "A component suspended while responding to synchronous input":
//   React.lazy() + Suspense causes suspension when a lazy component hasn't loaded yet.
//   Tab navigation in AppLayout uses synchronous state updates (NavLink clicks).
//   React throws when a component suspends during a synchronous event handler.
//
// FIX: Remove React.lazy() entirely. Use direct static imports for all pages.
//   - Eliminates the Suspense error completely
//   - All other fixes preserved: back-button guard, cache headers, /catalog alias

import { useEffect }     from 'react'
import { createBrowserRouter, RouterProvider, Navigate } from 'react-router-dom'
import { Toaster }       from 'react-hot-toast'
import { AuthProvider, useAuth } from './context/AuthContext'
import AppLayout         from './components/layout/AppLayout'

// ✅ DIRECT IMPORTS — no React.lazy(), no Suspense, no suspension on navigation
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

// ── Full-page loader ──────────────────────────────────────────────────────────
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

// ── Protected layout — guards all authenticated routes ────────────────────────
function ProtectedLayout() {
  const { user, loading } = useAuth()
  const wasLoggedOut = sessionStorage.getItem('loggedOut') === '1'

  // Prevent browser caching of protected pages
  useEffect(() => {
    const setMeta = (name, content) => {
      let el = document.querySelector(`meta[http-equiv="${name}"]`)
      if (!el) {
        el = document.createElement('meta')
        el.setAttribute('http-equiv', name)
        document.head.appendChild(el)
      }
      el.setAttribute('content', content)
    }
    setMeta('Cache-Control', 'no-cache, no-store, must-revalidate')
    setMeta('Pragma',        'no-cache')
    setMeta('Expires',       '0')
  }, [])

  if (loading)              return <FullPageLoader />
  if (wasLoggedOut && !user) return <Navigate to="/login" replace />
  if (!user)                return <Navigate to="/login" replace />

  // No Suspense — all pages eagerly imported, zero suspension risk on clicks
  return <AppLayout />
}

// ── Public layout — redirects authenticated users away ────────────────────────
function PublicLayout({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <FullPageLoader />
  const wasLoggedOut = sessionStorage.getItem('loggedOut') === '1'
  if (user && !wasLoggedOut) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

// ── Router ────────────────────────────────────────────────────────────────────
const router = createBrowserRouter([
  {
    path: '/login',
    element: <PublicLayout><LoginPage /></PublicLayout>,
  },
  {
    path: '/',
    element: <ProtectedLayout />,
    children: [
      { index: true,        element: <Navigate to="/dashboard" replace /> },
      { path: 'dashboard',  element: <DashboardPage /> },
      { path: 'sales',      element: <SalesPage /> },
      { path: 'sales/new',  element: <NewSalePage /> },
      { path: 'products',   element: <ProductsPage /> },
      { path: 'catalog',    element: <ProductsPage /> },   // alias — fixes /catalog 404
      { path: 'stock',      element: <StockPage /> },
      { path: 'transfers',  element: <TransfersPage /> },
      { path: 'returns',    element: <ReturnPage /> },
      { path: 'reports',    element: <ReportsPage /> },
      { path: 'gst',        element: <GSTPage /> },
      { path: 'expenses',   element: <ExpensesPage /> },
      { path: 'offers',     element: <OffersPage /> },
      { path: 'users',      element: <UsersPage /> },
      { path: 'app-config', element: <AppConfigPage /> },
      { path: 'my-profile', element: <MyProfilePage /> },
      { path: '*',          element: <Navigate to="/dashboard" replace /> },
    ],
  },
])

// ── App root ──────────────────────────────────────────────────────────────────
export default function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3500,
          style: {
            background: '#091328',
            color:      '#dee5ff',
            border:     '1px solid rgba(64,72,93,0.3)',
            fontSize:   '13px',
            fontFamily: 'Inter, sans-serif',
          },
          success: { iconTheme: { primary: '#96f8ff', secondary: '#091328' } },
          error:   { iconTheme: { primary: '#ff716c', secondary: '#091328' } },
        }}
      />
    </AuthProvider>
  )
}
