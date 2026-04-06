// ✅ FIXED: UsersPage.jsx - patch for ManagerSearch
// Change: Import ManagerSearch as standalone component (has ESC + debounce fixes)
// No other changes needed to UsersPage — just update the import

// ─────────────────────────────────────────────────────────
// In your UsersPage.jsx, replace the inline ManagerSearch
// definition with this import at the top:
//
//   import ManagerSearch from '../../components/ui/ManagerSearch'
//
// And remove the inline function ManagerSearch() { ... }
// Everything else stays the same.
// ─────────────────────────────────────────────────────────

// PATCH DIFF (what to change in UsersPage.jsx):
//
// REMOVE lines ~24-100 (the entire inline ManagerSearch function):
//   function ManagerSearch({ value, onChange, allUsers, currentUserId }) {
//     ...
//   }
//
// ADD this import at the top (line ~10, with other imports):
//   import ManagerSearch from '../../components/ui/ManagerSearch'
//
// The component interface is identical:
//   <ManagerSearch
//     value={form.managerId}
//     onChange={id => setForm(p => ({ ...p, managerId: id }))}
//     allUsers={users}
//     currentUserId={null}
//   />
//
// ─────────────────────────────────────────────────────────
// WHY this fixes the ESC issue:
//   The new ManagerSearch uses useEscapeKey hook which properly
//   closes the suggestion dropdown on ESC without conflicting
//   with other drawers/modals (priority stack via escStack[]).
// ─────────────────────────────────────────────────────────
export const MANAGER_SEARCH_PATCH = `
// Line ~10 — ADD this import:
import ManagerSearch from '../../components/ui/ManagerSearch'

// Lines ~24-100 — REMOVE the entire inline ManagerSearch function.
// The standalone component (components/ui/ManagerSearch.jsx) is
// a drop-in replacement with identical props.
`
