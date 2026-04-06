// hooks/useColumnConfig.js
// Reusable column visibility + order configuration
// Persists to localStorage per module key
// Supports drag-and-drop reorder and show/hide toggle

import { useState, useCallback, useEffect } from 'react'

/**
 * @param {string} moduleKey - unique key per module e.g. 'users', 'sales'
 * @param {Array}  defaultCols - [{ id, label, visible, required? }]
 */
export function useColumnConfig(moduleKey, defaultCols) {
  const storageKey = `col_config_${moduleKey}`

  const load = () => {
    try {
      const saved = localStorage.getItem(storageKey)
      if (!saved) return defaultCols
      const parsed = JSON.parse(saved)
      // Merge saved with default (handle new columns added later)
      const merged = defaultCols.map(dc => {
        const found = parsed.find(p => p.id === dc.id)
        return found ? { ...dc, visible: found.visible } : dc
      })
      // Sort by saved order
      const savedOrder = parsed.map(p => p.id)
      merged.sort((a, b) => {
        const ia = savedOrder.indexOf(a.id)
        const ib = savedOrder.indexOf(b.id)
        if (ia === -1) return 1
        if (ib === -1) return -1
        return ia - ib
      })
      return merged
    } catch { return defaultCols }
  }

  const [columns, setColumns] = useState(load)

  const save = useCallback((cols) => {
    localStorage.setItem(storageKey, JSON.stringify(
      cols.map(c => ({ id: c.id, visible: c.visible }))
    ))
  }, [storageKey])

  const toggleColumn = useCallback((id) => {
    setColumns(prev => {
      const next = prev.map(c => c.id === id && !c.required ? { ...c, visible: !c.visible } : c)
      save(next)
      return next
    })
  }, [save])

  const reorderColumns = useCallback((fromIdx, toIdx) => {
    setColumns(prev => {
      const next = [...prev]
      const [moved] = next.splice(fromIdx, 1)
      next.splice(toIdx, 0, moved)
      save(next)
      return next
    })
  }, [save])

  const resetToDefault = useCallback(() => {
    localStorage.removeItem(storageKey)
    setColumns(defaultCols)
  }, [storageKey, defaultCols])

  const visibleColumns = columns.filter(c => c.visible)

  return { columns, visibleColumns, toggleColumn, reorderColumns, resetToDefault }
}
