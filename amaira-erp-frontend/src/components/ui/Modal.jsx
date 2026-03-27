import { useEffect } from 'react'
import { X } from 'lucide-react'

export default function Modal({ title, onClose, children, wide = false }) {
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Panel — flex column with max-height so content scrolls, footer sticks */}
      <div className={`
        relative bg-surface-1 border border-surface-3 rounded-xl shadow-card
        animate-slide-up flex flex-col
        max-h-[90vh] overflow-hidden
        ${wide ? 'w-full max-w-2xl' : 'w-full max-w-md'}
      `}>
        {/* Header — sticky */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-surface-3 flex-shrink-0">
          <h3 className="text-ink font-semibold text-base font-display">{title}</h3>
          <button onClick={onClose}
            className="text-ink-faint hover:text-ink transition-colors p-1 rounded-lg hover:bg-surface-2">
            <X size={16} />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto p-5">
          {children}
        </div>
      </div>
    </div>
  )
}
