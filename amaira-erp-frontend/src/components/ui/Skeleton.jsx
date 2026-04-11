// components/ui/Skeleton.jsx
// Reusable skeleton loaders for all pages.
// Eliminates blank "loading..." states with proper content-shaped placeholders.

// ── Inline skeleton bar ────────────────────────────────────
export function SkeletonBar({ w = 'w-24', h = 'h-4', className = '' }) {
  return (
    <div className={`${h} ${w} bg-surface-container-high rounded animate-pulse ${className}`} />
  )
}

// ── Skeleton table body (n rows × visible cols) ────────────
export function SkeletonTable({ cols = 5, rows = 8 }) {
  const widths = ['w-3/4', 'w-1/2', 'w-2/3', 'w-1/3', 'w-1/2', 'w-2/5', 'w-3/5']
  return (
    <tbody>
      {Array.from({ length: rows }).map((_, r) => (
        <tr key={r} className="border-b border-outline-variant/8">
          {Array.from({ length: cols }).map((_, c) => (
            <td key={c} className="px-3 py-3">
              <div
                className={`h-3.5 bg-surface-container-high rounded animate-pulse ${widths[(r * cols + c) % widths.length]}`}
                style={{ animationDelay: `${(r * 40 + c * 15) % 300}ms` }}
              />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  )
}

// ── Skeleton stat card ─────────────────────────────────────
export function SkeletonStatCard() {
  return (
    <div className="stat-card space-y-3 animate-pulse">
      <div className="w-8 h-8 rounded-lg bg-surface-container-high" />
      <div className="h-7 w-20 bg-surface-container-high rounded" />
      <div className="h-3 w-14 bg-surface-container-high rounded" />
    </div>
  )
}

// ── Skeleton page header ───────────────────────────────────
export function SkeletonHeader() {
  return (
    <div className="flex items-center justify-between animate-pulse">
      <div className="space-y-2">
        <div className="h-7 w-40 bg-surface-container-high rounded" />
        <div className="h-3 w-24 bg-surface-container-high rounded" />
      </div>
      <div className="h-9 w-28 bg-surface-container-high rounded-xl" />
    </div>
  )
}

// ── Skeleton card (generic) ────────────────────────────────
export function SkeletonCard({ lines = 3 }) {
  return (
    <div className="glass-card p-5 space-y-3 animate-pulse">
      <div className="h-4 w-1/2 bg-surface-container-high rounded" />
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className={`h-3 bg-surface-container-high rounded ${i % 2 === 0 ? 'w-full' : 'w-3/4'}`} />
      ))}
    </div>
  )
}

// ── Full page skeleton (header + stats + table) ────────────
export function PageSkeleton({ statsCount = 3, tableRows = 8, tableCols = 5 }) {
  return (
    <div className="space-y-5 animate-fade-in">
      <SkeletonHeader />
      {statsCount > 0 && (
        <div className={`grid grid-cols-${statsCount} gap-4`}>
          {Array.from({ length: statsCount }).map((_, i) => (
            <SkeletonStatCard key={i} />
          ))}
        </div>
      )}
      <div className="glass-card overflow-hidden">
        <div className="px-5 py-4 border-b border-outline-variant/10 animate-pulse">
          <div className="h-4 w-32 bg-surface-container-high rounded" />
        </div>
        <table className="w-full">
          <thead>
            <tr className="border-b border-outline-variant/10">
              {Array.from({ length: tableCols }).map((_, i) => (
                <th key={i} className="px-3 py-3 text-left">
                  <div className="h-3 w-16 bg-surface-container-high rounded animate-pulse" />
                </th>
              ))}
            </tr>
          </thead>
          <SkeletonTable rows={tableRows} cols={tableCols} />
        </table>
      </div>
    </div>
  )
}

// ── Error state ────────────────────────────────────────────
export function ErrorState({ message, onRetry }) {
  return (
    <div className="glass-card p-8 text-center space-y-4 border border-error/20 animate-fade-in">
      <span className="material-symbols-outlined text-5xl text-error/40 block">error</span>
      <div>
        <p className="text-on-surface font-semibold">Failed to load</p>
        <p className="text-on-surface-variant text-sm mt-1">{message || 'Something went wrong'}</p>
      </div>
      {onRetry && (
        <button onClick={onRetry} className="btn-primary mx-auto cursor-pointer">
          <span className="material-symbols-outlined text-sm">refresh</span>
          Try Again
        </button>
      )}
    </div>
  )
}

// ── Empty state ────────────────────────────────────────────
export function EmptyState({ icon = 'inbox', title, description, action, actionLabel }) {
  return (
    <div className="p-12 text-center space-y-3 animate-fade-in">
      <span className="material-symbols-outlined text-5xl text-outline/20 block">{icon}</span>
      {title && <p className="text-on-surface font-medium">{title}</p>}
      {description && <p className="text-on-surface-variant text-sm">{description}</p>}
      {action && (
        <button onClick={action} className="btn-primary mx-auto cursor-pointer">
          {actionLabel || 'Get started'}
        </button>
      )}
    </div>
  )
}
