// hooks/useOutsideClick.js
// Fires callback when user clicks outside the referenced element.
// Cleans up listener on unmount.
//
// Usage:
//   const ref = useOutsideClick(() => setOpen(false))
//   <div ref={ref}>...</div>
//
// OR pass an existing ref:
//   const ref = useRef()
//   useOutsideClick(() => setOpen(false), ref)

import { useEffect, useRef } from 'react'

export function useOutsideClick(callback, externalRef) {
  const internalRef = useRef(null)
  const ref         = externalRef || internalRef

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        callback()
      }
    }
    // mousedown fires before blur/focus, catches all pointer types
    document.addEventListener('mousedown', handler)
    document.addEventListener('touchstart', handler, { passive: true })
    return () => {
      document.removeEventListener('mousedown', handler)
      document.removeEventListener('touchstart', handler)
    }
  }, [callback, ref])

  return ref
}

export default useOutsideClick
