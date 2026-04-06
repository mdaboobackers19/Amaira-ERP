// ✅ FIXED: ColumnCustomizer.jsx
// Root cause: drawer had NO ESC handler, only close button
// Fix: useEscapeKey hook + smooth slide-in animation

import { useState, useRef } from 'react'
import { useEscapeKey } from '../../hooks/useEscapeKey'

export default function ColumnCustomizer({ columns, onToggle, onReorder, onReset, onClose }) {
  const [draggingIdx, setDraggingIdx] = useState(null)
  const [overIdx,     setOverIdx]     = useState(null)

  // ✅ FIX: ESC closes the column customizer drawer
  useEscapeKey(onClose, true)

  const handleDragStart = (idx) => setDraggingIdx(idx)
  const handleDragEnter = (idx) => setOverIdx(idx)
  const handleDragEnd   = () => {
    if (draggingIdx !== null && overIdx !== null && draggingIdx !== overIdx) {
      onReorder(draggingIdx, overIdx)
    }
    setDraggingIdx(null)
    setOverIdx(null)
  }

  const visibleCount = columns.filter(c => c.visible).length

  return (
    <div className="fixed inset-0 z-[300] flex justify-end">
      {/* Backdrop — click outside closes */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      <div className="relative z-10 w-80 h-full bg-surface-container-low border-l border-outline-variant/15 flex flex-col shadow-2xl animate-slide-in-right">
        {/* Header */}
        <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between flex-shrink-0">
          <div>
            <h3 className="text-on-surface font-bold text-sm">Customize Columns</h3>
            <p className="text-outline text-[10px] mt-0.5">{visibleCount} of {columns.length} visible · ESC to close</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onReset}
              className="text-outline hover:text-on-surface text-[10px] underline underline-offset-2 cursor-pointer"
            >
              Reset
            </button>
            <button
              onClick={onClose}
              className="btn-ghost p-1.5 cursor-pointer"
              title="Close (ESC)"
            >
              <span className="material-symbols-outlined text-sm">close</span>
            </button>
          </div>
        </div>

        {/* Help */}
        <div className="px-5 py-3 bg-primary/5 border-b border-outline-variant/10">
          <p className="text-on-surface-variant text-[10px] leading-relaxed">
            Drag rows to reorder columns. Toggle to show/hide. Changes apply instantly.
          </p>
        </div>

        {/* Column list */}
        <div className="flex-1 overflow-y-auto py-2">
          {columns.map((col, idx) => (
            <div
              key={col.id}
              draggable
              onDragStart={() => handleDragStart(idx)}
              onDragEnter={() => handleDragEnter(idx)}
              onDragEnd={handleDragEnd}
              onDragOver={e => e.preventDefault()}
              className={`
                flex items-center gap-3 px-5 py-3 transition-all cursor-grab active:cursor-grabbing
                ${draggingIdx === idx ? 'opacity-40 scale-[0.98]' : ''}
                ${overIdx === idx && draggingIdx !== idx ? 'bg-primary/8 border-t border-primary/25' : 'hover:bg-surface-container'}
              `}
            >
              {/* Drag handle */}
              <span className="material-symbols-outlined text-outline text-base flex-shrink-0 select-none">
                drag_indicator
              </span>

              {/* Toggle */}
              <button
                type="button"
                onClick={() => !col.required && onToggle(col.id)}
                disabled={col.required}
                className={`
                  relative w-9 h-5 rounded-full transition-colors flex-shrink-0
                  ${col.visible ? 'bg-primary/30 border border-primary/50' : 'bg-surface-container-high border border-outline-variant/30'}
                  ${col.required ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
                `}
              >
                <div className={`
                  absolute top-0.5 w-4 h-4 rounded-full transition-all shadow-sm
                  ${col.visible ? 'right-0.5 bg-primary' : 'left-0.5 bg-outline/50'}
                `} />
              </button>

              {/* Label */}
              <div className="flex-1 min-w-0">
                <p className={`text-sm font-medium ${col.visible ? 'text-on-surface' : 'text-outline'}`}>
                  {col.label}
                </p>
                {col.required && (
                  <p className="text-[10px] text-outline">Required — cannot hide</p>
                )}
              </div>

              {/* Status indicator */}
              <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${col.visible ? 'bg-primary' : 'bg-outline/30'}`} />
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-outline-variant/10 flex-shrink-0">
          <button
            onClick={onClose}
            className="btn-primary w-full justify-center text-sm cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">check</span>
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
