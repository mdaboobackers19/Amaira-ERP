import { createBrowserRouter, RouterProvider, Navigate, Outlet } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { AuthProvider, useAuth } from './context/AuthContext'
import AppLayout from './components/layout/AppLayout'

import LoginPage      from './pages/auth/LoginPage'
import DashboardPage  from './pages/dashboard/DashboardPage'
import SalesPage      from './pages/sales/SalesPage'
import NewSalePage    from './pages/sales/NewSalePage'
import ProductsPage   from './pages/products/ProductsPage'
import StockPage      from './pages/stock/StockPage'
import TransfersPage  from './pages/transfers/TransfersPage'
import ReportsPage    from './pages/reports/ReportsPage'
import GSTPage        from './pages/gst/GSTPage'
import ExpensesPage   from './pages/expenses/ExpensesPage'
import OffersPage     from './pages/offers/OffersPage'
import UsersPage      from './pages/users/UsersPage'

function ProtectedLayout() {
  const { user, loading } = useAuth()
  if (loading) return <FullPageLoader />
  if (!user)   return <Navigate to="/login" replace />
  return <AppLayout />
}

function PublicLayout({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <FullPageLoader />
  if (user)    return <Navigate to="/dashboard" replace />
  return children
}

function FullPageLoader() {
  return (
    <div className="min-h-screen bg-surface flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="w-10 h-10 border-2 border-brand-500/30 border-t-brand-500 rounded-full animate-spin" />
        <p className="text-ink-faint text-sm">Loading Amaira ERP...</p>
      </div>
    </div>
  )
}

const router = createBrowserRouter([
  {
    path: '/login',
    element: <PublicLayout><LoginPage /></PublicLayout>,
  },
  {
    path: '/',
    element: <ProtectedLayout />,
    children: [
      { index: true,           element: <Navigate to="/dashboard" replace /> },
      { path: 'dashboard',     element: <DashboardPage /> },
      { path: 'sales',         element: <SalesPage /> },
      { path: 'sales/new',     element: <NewSalePage /> },
      { path: 'products',      element: <ProductsPage /> },
      { path: 'stock',         element: <StockPage /> },
      { path: 'transfers',     element: <TransfersPage /> },
      { path: 'reports',       element: <ReportsPage /> },
      { path: 'gst',           element: <GSTPage /> },
      { path: 'expenses',      element: <ExpensesPage /> },
      { path: 'offers',        element: <OffersPage /> },
      { path: 'users',         element: <UsersPage /> },
      { path: '*',             element: <Navigate to="/dashboard" replace /> },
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
          style: {
            background: '#091328', color: '#dee5ff',
            border: '1px solid rgba(64,72,93,0.3)', fontSize: '13px',
            fontFamily: 'Inter, sans-serif',
          },
          success: { iconTheme: { primary: '#96f8ff', secondary: '#091328' } },
          error:   { iconTheme: { primary: '#ff716c', secondary: '#091328' } },
        }}
      />
    </AuthProvider>
  )
}
