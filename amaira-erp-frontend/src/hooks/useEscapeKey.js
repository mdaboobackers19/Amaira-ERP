// hooks/useEscapeKey.js
// Fires callback when ESC is pressed.
// Supports priority level to prevent multiple ESC handlers conflicting
// (highest priority = most recently opened drawer wins).
//
// Usage:
//   useEscapeKey(onClose)           — always active
//   useEscapeKey(onClose, isOpen)   — only active when isOpen = true

import { useEffect } from 'react'

let escStack = []  // stack of handlers, last = highest priority

export function useEscapeKey(callback, active = true) {
  useEffect(() => {
    if (!active) return

    const handler = (e) => {
      if (e.key !== 'Escape') return
      // Only fire the topmost (most recently registered) handler
      if (escStack.length && escStack[escStack.length - 1] === handler) {
        e.stopPropagation()
        callback()
      }
    }

    escStack.push(handler)
    document.addEventListener('keydown', handler, true)

    return () => {
      document.removeEventListener('keydown', handler, true)
      escStack = escStack.filter(h => h !== handler)
    }
  }, [callback, active])
}

export default useEscapeKey
