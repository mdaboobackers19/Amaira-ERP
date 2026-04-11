// components/ui/DropdownPortal.jsx
//
// PROBLEM SOLVED: Dropdowns inside modals, drawers, and overflow:hidden containers
// were clipped because `absolute` positioning is constrained by the nearest
// `position:relative` ancestor. When that ancestor has `overflow:hidden`
// (e.g. glass-card, modal panels) the dropdown is simply cut off.
//
// SOLUTION: Render the dropdown through a React Portal directly into document.body.
// Position it with `position:fixed` calculated from the trigger element's
// getBoundingClientRect(). This escapes all ancestor clip contexts.
//
// Z-INDEX HIERARCHY (agreed system-wide):
//   sidebar     :  20  (AppLayout sidebar)
//   topbar      :  30  (AppLayout header)
//   branch drop :  50  (AppLayout branch selector — z-50)
//   modal       : 200  (z-[200])
//   drawer      : 300  (z-[300] — ApprovalDrawer, ReturnDrawer)
//   dropdown    : 400  (this component — above all modals & drawers)
//   toast       : 500  (react-hot-toast default)
//
// USAGE:
//   import { useDropdownPortal } from './DropdownPortal'
//
//   function MySearch() {
//     const { triggerRef, DropdownPortal, isOpen, open, close } = useDropdownPortal()
//
//     return (
//       <div ref={triggerRef}>
//         <input onFocus={open} />
//         <DropdownPortal>
//           <ul>...</ul>
//         </DropdownPortal>
//       </div>
//     )
//   }

import { useState, useRef, useEffect, useCallback, useLayoutEffect } from 'react'
import { createPortal } from 'react-dom'
import { useOutsideClick } from '../../hooks/useOutsideClick'
import { useEscapeKey }    from '../../hooks/useEscapeKey'

// ── Core portal component ──────────────────────────────────────────────────────
// Renders children into document.body with fixed positioning aligned to trigger.
//
// Props:
//   triggerRef     — ref attached to the input / button that opens the dropdown
//   isOpen         — controlled boolean
//   onClose        — called when ESC pressed or outside click
//   children       — dropdown content
//   minWidth       — override min-width (default: match trigger width)
//   placement      — 'bottom' | 'top' (default: 'bottom', auto-flips if no room)
//   className      — extra classes on the portal wrapper div

export function DropdownPortalBase({
  triggerRef,
  isOpen,
  onClose,
  children,
  minWidth,
  placement = 'bottom',
  className = '',
}) {
  const [style, setStyle] = useState({ top: 0, left: 0, width: 0 })
  const dropRef = useRef(null)

  // Recalculate position whenever isOpen changes or window scrolls/resizes
  const reposition = useCallback(() => {
    if (!triggerRef.current || !isOpen) return

    const rect = triggerRef.current.getBoundingClientRect()
    const viewportH = window.innerHeight
    const dropH = dropRef.current?.offsetHeight || 320  // estimated height

    // Auto-flip: if not enough room below, go above
    const goAbove = placement === 'top' ||
      (placement === 'bottom' && rect.bottom + dropH > viewportH && rect.top > dropH)

    setStyle({
      position: 'fixed',
      top:    goAbove ? rect.top - dropH - 4 : rect.bottom + 4,
      left:   rect.left,
      width:  minWidth ?? rect.width,
      zIndex: 400,
    })
  }, [triggerRef, isOpen, minWidth, placement])

  useLayoutEffect(() => {
    reposition()
  }, [reposition])

  useEffect(() => {
    if (!isOpen) return
    window.addEventListener('scroll',  reposition, true)
    window.addEventListener('resize',  reposition)
    return () => {
      window.removeEventListener('scroll', reposition, true)
      window.removeEventListener('resize', reposition)
    }
  }, [isOpen, reposition])

  // Outside click — clicks on the trigger itself are handled by the parent
  useOutsideClick(onClose, triggerRef)

  // ESC — highest priority (most recently opened dropdown wins)
  useEscapeKey(onClose, isOpen)

  if (!isOpen) return null

  return createPortal(
    <div
      ref={dropRef}
      style={style}
      className={`
        glass-card shadow-glass animate-slide-up
        border border-outline-variant/20
        ${className}
      `}
      // Prevent the portal click from bubbling to document and closing the dropdown
      onMouseDown={e => e.stopPropagation()}
    >
      {children}
    </div>,
    document.body,
  )
}

// ── Convenience hook ───────────────────────────────────────────────────────────
// Returns everything needed to add a portal dropdown to any component.
//
// Returned object:
//   triggerRef    — attach to the container element (input wrapper / button)
//   DropdownPortal — pre-bound component; just pass children
//   isOpen, open, close, toggle

export function useDropdownPortal(placement = 'bottom') {
  const [isOpen, setIsOpen] = useState(false)
  const triggerRef = useRef(null)

  const open   = useCallback(() => setIsOpen(true),  [])
  const close  = useCallback(() => setIsOpen(false), [])
  const toggle = useCallback(() => setIsOpen(v => !v), [])

  // DropdownPortal is a stable component reference
  const DropdownPortal = useCallback(
    ({ children, className = '', minWidth }) => (
      <DropdownPortalBase
        triggerRef={triggerRef}
        isOpen={isOpen}
        onClose={close}
        placement={placement}
        className={className}
        minWidth={minWidth}
      >
        {children}
      </DropdownPortalBase>
    ),
    [isOpen, close, placement],
  )

  return { triggerRef, DropdownPortal, isOpen, open, close, toggle }
}

// ── Keyboard-navigable suggestion list ────────────────────────────────────────
// Drop-in children component for DropdownPortal when rendering a suggestion list.
//
// Props:
//   items          — array of objects
//   onSelect       — (item) => void
//   renderItem     — (item, isFocused) => ReactNode
//   keyExtractor   — (item) => string
//   maxHeight      — CSS string, default '13rem'
//   emptyLabel     — shown when items=[]
//   header         — optional ReactNode above the list

export function SuggestionList({
  items = [],
  onSelect,
  renderItem,
  keyExtractor,
  maxHeight = '13rem',
  emptyLabel = 'No results',
  header,
}) {
  const [focusedIdx, setFocusedIdx] = useState(0)
  const listRef = useRef(null)

  // Reset focus when list changes
  useEffect(() => setFocusedIdx(0), [items])

  // Keyboard navigation — listens on the portal div
  const handleKeyDown = useCallback((e) => {
    if (items.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setFocusedIdx(i => Math.min(i + 1, items.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setFocusedIdx(i => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (items[focusedIdx]) onSelect(items[focusedIdx])
    }
  }, [items, focusedIdx, onSelect])

  // Scroll focused item into view
  useEffect(() => {
    const el = listRef.current?.children[focusedIdx]
    el?.scrollIntoView({ block: 'nearest' })
  }, [focusedIdx])

  return (
    <div onKeyDown={handleKeyDown}>
      {header && (
        <div className="px-3 py-1.5 border-b border-outline-variant/10">
          {header}
        </div>
      )}

      {items.length === 0 ? (
        <div className="px-3 py-4 text-center text-outline text-xs">{emptyLabel}</div>
      ) : (
        <div
          ref={listRef}
          className="overflow-y-auto divide-y divide-outline-variant/8"
          style={{ maxHeight }}
        >
          {items.map((item, idx) => (
            <div
              key={keyExtractor(item)}
              onClick={() => onSelect(item)}
              onMouseEnter={() => setFocusedIdx(idx)}
              className={`
                cursor-pointer transition-colors
                ${idx === focusedIdx ? 'bg-white/8' : 'hover:bg-white/5'}
              `}
            >
              {renderItem(item, idx === focusedIdx)}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
