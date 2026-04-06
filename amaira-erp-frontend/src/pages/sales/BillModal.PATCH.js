// ✅ FIX PATCH: BillModal in SalesPage.jsx and NewSalePage confirm modal
// Add ESC handling to these two components
//
// INSTRUCTION: In SalesPage.jsx, update the BillModal function component.
// Add these two lines after "if (!sale) return null":
//
//   // ✅ FIX: ESC closes bill modal
//   useEscapeKey(onClose, true)
//
// Also add import at top of SalesPage.jsx:
//   import { useEscapeKey } from '../../hooks/useEscapeKey'
//
// ─────────────────────────────────────────────────────────
// For NewSalePage.jsx confirm modal, add this useEffect:
//
//   useEffect(() => {
//     if (!showConfirm) return
//     const h = (e) => {
//       if (e.key === 'Escape') {
//         setShowConfirm(false)
//         if (blocker.reset) blocker.reset()
//       }
//     }
//     document.addEventListener('keydown', h)
//     return () => document.removeEventListener('keydown', h)
//   }, [showConfirm, blocker])
//
// ─────────────────────────────────────────────────────────
// Full patched BillModal function signature (replace existing):

import { useEscapeKey } from '../../hooks/useEscapeKey'

// Usage in BillModal component:
export function BillModalEscPatch() {
  // Add this inside BillModal, after the "if (!sale) return null" guard:
  //
  // useEscapeKey(onClose, true)  // ← ADD THIS LINE
  //
  // No other changes needed.
}

// The useEscapeKey hook uses a priority stack so ESC correctly closes
// only the topmost open layer (BillModal over ReturnDrawer etc.)
