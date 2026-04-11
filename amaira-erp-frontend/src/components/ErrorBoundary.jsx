// components/ErrorBoundary.jsx
// Global React error boundary — prevents full app crash on page errors.
// Used as `errorElement` on routes in App.jsx.
//
// Usage in App.jsx routes:
//   { path: 'sales', element: <SalesPage />, errorElement: <RouteErrorFallback /> }

import { Component } from 'react'
import { useRouteError, useNavigate, isRouteErrorResponse } from 'react-router-dom'

// ── Route-level error element (used in createBrowserRouter children) ──────────
export function RouteErrorFallback() {
  const error     = useRouteError()
  const navigate  = useNavigate()
  const isNotFound = isRouteErrorResponse(error) && error.status === 404

  const message = isNotFound
    ? 'This page does not exist.'
    : (error?.message || error?.statusText || 'An unexpected error occurred.')

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] p-8 animate-fade-in">
      <div className="glass-card max-w-md w-full p-8 text-center space-y-5">
        <div className="w-16 h-16 rounded-full bg-error/10 border border-error/20 flex items-center justify-center mx-auto">
          <span className="material-symbols-outlined text-error text-3xl">
            {isNotFound ? 'search_off' : 'error'}
          </span>
        </div>
        <div>
          <p className="text-on-surface font-bold text-lg">
            {isNotFound ? 'Page Not Found' : 'Something went wrong'}
          </p>
          <p className="text-on-surface-variant text-sm mt-2 break-words">{message}</p>
        </div>
        <div className="flex gap-3 justify-center">
          <button
            onClick={() => navigate(-1)}
            className="btn-secondary cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">arrow_back</span>
            Go Back
          </button>
          <button
            onClick={() => navigate('/dashboard', { replace: true })}
            className="btn-primary cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">home</span>
            Dashboard
          </button>
        </div>
        {!isNotFound && (
          <button
            onClick={() => window.location.reload()}
            className="text-outline text-xs hover:text-on-surface transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm align-middle mr-1">refresh</span>
            Reload page
          </button>
        )}
      </div>
    </div>
  )
}

// ── Class-based boundary for non-route component errors ───────────────────────
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info.componentStack)
  }

  render() {
    if (!this.state.hasError) return this.props.children

    const { fallback } = this.props
    if (fallback) return fallback(this.state.error, () => this.setState({ hasError: false, error: null }))

    return (
      <div className="glass-card p-8 text-center space-y-4 border border-error/20 animate-fade-in m-4">
        <span className="material-symbols-outlined text-4xl text-error/40 block">error</span>
        <div>
          <p className="text-on-surface font-semibold">Component crashed</p>
          <p className="text-on-surface-variant text-sm mt-1">
            {this.state.error?.message || 'An unexpected error occurred.'}
          </p>
        </div>
        <button
          onClick={() => this.setState({ hasError: false, error: null })}
          className="btn-primary mx-auto cursor-pointer"
        >
          <span className="material-symbols-outlined text-sm">refresh</span>
          Retry
        </button>
      </div>
    )
  }
}

export default ErrorBoundary
