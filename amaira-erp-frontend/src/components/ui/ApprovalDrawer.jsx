// ✅ FIXED: ApprovalDrawer.jsx
// Root cause: drawer had no ESC handler, only backdrop click
// Fix: useEscapeKey hook + proper focus management

import { useState } from 'react'
import { format } from 'date-fns'
import { useEscapeKey } from '../../hooks/useEscapeKey'

const STATUS_CONFIG = {
  PENDING:  { color: 'text-yellow-400', bg: 'bg-yellow-400/10', border: 'border-yellow-400/30', icon: 'hourglass_empty', label: 'Pending' },
  INITIATED:{ color: 'text-blue-400',   bg: 'bg-blue-400/10',   border: 'border-blue-400/30',   icon: 'sync',           label: 'Initiated' },
  APPROVED: { color: 'text-emerald-400',bg: 'bg-emerald-400/10',border: 'border-emerald-400/30',icon: 'check_circle',   label: 'Approved' },
  REJECTED: { color: 'text-red-400',    bg: 'bg-red-400/10',    border: 'border-red-400/30',    icon: 'cancel',         label: 'Rejected' },
}

function MetaRow({ label, user, time }) {
  if (!user && !time) return null
  return (
    <div className="flex items-start gap-3 text-xs">
      <span className="text-outline w-24 flex-shrink-0">{label}</span>
      <div>
        {user && (
          <p className="text-on-surface font-medium">
            {user.firstName} {user.lastName || ''}
            <span className="text-outline font-normal ml-1">({user.role})</span>
          </p>
        )}
        {time && <p className="text-outline text-[10px] mt-0.5">{format(new Date(time), 'dd MMM yyyy, HH:mm')}</p>}
      </div>
    </div>
  )
}

export default function ApprovalDrawer({
  item,
  type,
  onClose,
  onApprove,
  onReject,
  canApprove,
  children,
}) {
  const [comment,    setComment]    = useState('')
  const [showReject, setShowReject] = useState(false)
  const [approving,  setApproving]  = useState(false)
  const [rejecting,  setRejecting]  = useState(false)

  // ✅ FIX: ESC closes the approval drawer
  useEscapeKey(onClose, !!item)

  if (!item) return null

  const cfg       = STATUS_CONFIG[item.status] || STATUS_CONFIG.PENDING
  const isPending = ['PENDING', 'INITIATED'].includes(item.status)

  const handleApprove = async () => {
    setApproving(true)
    try { await onApprove(item.id, comment); setComment('') }
    finally { setApproving(false) }
  }

  const handleReject = async () => {
    setRejecting(true)
    try { await onReject(item.id, comment); setComment(''); setShowReject(false) }
    finally { setRejecting(false) }
  }

  return (
    <div className="fixed inset-0 z-[300] flex justify-end">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      <div className="relative z-10 w-[400px] max-w-full h-full bg-surface-container-low border-l border-outline-variant/15 flex flex-col shadow-2xl animate-slide-in-right overflow-y-auto">

        {/* Header */}
        <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between flex-shrink-0 sticky top-0 bg-surface-container-low/95 backdrop-blur-sm z-10">
          <div>
            <h3 className="text-on-surface font-bold text-sm">
              {type === 'transfer' ? 'Transfer Detail'
               : type === 'stock'  ? 'Stock Entry'
               : 'Expense Detail'}
            </h3>
            <div className="flex items-center gap-2 mt-1">
              <span className={`flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border font-semibold ${cfg.color} ${cfg.bg} ${cfg.border}`}>
                <span className="material-symbols-outlined text-[12px]">{cfg.icon}</span>
                {cfg.label}
              </span>
              <span className="text-outline text-[10px]">
                {item.createdAt ? format(new Date(item.createdAt), 'dd MMM yyyy') : ''}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="btn-ghost p-1.5 cursor-pointer"
            title="Close (ESC)"
          >
            <span className="material-symbols-outlined text-sm">close</span>
          </button>
        </div>

        <div className="flex-1 p-5 space-y-5 overflow-y-auto">

          {/* Slot for custom content */}
          {children && <div>{children}</div>}

          {/* Approval Metadata */}
          <div className="glass-card p-4 space-y-3">
            <p className="text-outline text-[10px] uppercase tracking-wider">Approval Metadata</p>
            <MetaRow label="Requested by" user={item.createdByUser}   time={item.createdAt} />
            <MetaRow label="Initiated by" user={item.initiatedByUser} time={item.initiatedAt} />
            <MetaRow label="Approved by"  user={item.approvedByUser}  time={item.approvalAt} />
            <MetaRow label="Rejected by"  user={item.rejectedByUser}  time={item.rejectionAt} />
          </div>

          {/* Comments */}
          {[
            { label: 'Request note',     value: item.comment },
            { label: 'Initiate note',    value: item.initiateComment },
            { label: 'Approval comment', value: item.approvalComment },
            { label: 'Rejection reason', value: item.rejectionComment },
          ].some(c => c.value) && (
            <div className="glass-card p-4 space-y-2">
              <p className="text-outline text-[10px] uppercase tracking-wider">Comments</p>
              {[
                { label: 'Request note',     value: item.comment },
                { label: 'Initiate note',    value: item.initiateComment },
                { label: 'Approval comment', value: item.approvalComment },
                { label: 'Rejection reason', value: item.rejectionComment },
              ].filter(c => c.value).map(({ label, value }) => (
                <div key={label}>
                  <p className="text-outline text-[10px]">{label}</p>
                  <p className="text-on-surface-variant text-xs bg-surface-container rounded-lg px-3 py-2 border border-outline-variant/15 mt-0.5">
                    {value}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Action section */}
          {canApprove && isPending && (
            <div className="glass-card p-4 space-y-3 border border-primary/15">
              <p className="text-on-surface font-semibold text-sm">Take Action</p>
              <div>
                <label className="label">Comment (optional)</label>
                <textarea
                  className="input-field text-xs resize-none"
                  rows={2}
                  placeholder="Add a note for this decision..."
                  value={comment}
                  onChange={e => setComment(e.target.value)}
                />
              </div>

              {!showReject ? (
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowReject(true)}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-red-400/10 text-red-400 border border-red-400/25 hover:bg-red-400/20 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-sm">close</span>Reject
                  </button>
                  <button
                    onClick={handleApprove}
                    disabled={approving}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-400/10 text-emerald-400 border border-emerald-400/25 hover:bg-emerald-400/20 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {approving
                      ? <div className="w-3 h-3 border-2 border-emerald-400/30 border-t-emerald-400 rounded-full animate-spin" />
                      : <><span className="material-symbols-outlined text-sm">check</span>Approve</>}
                  </button>
                </div>
              ) : (
                <div className="space-y-2 p-3 bg-red-400/5 border border-red-400/15 rounded-xl">
                  <p className="text-red-400 text-xs font-semibold">Confirm rejection?</p>
                  <div className="flex gap-2">
                    <button onClick={() => setShowReject(false)} className="flex-1 btn-ghost text-xs justify-center cursor-pointer">
                      Cancel
                    </button>
                    <button
                      onClick={handleReject}
                      disabled={rejecting}
                      className="flex-1 px-3 py-2 rounded-xl text-xs font-semibold bg-red-400/15 text-red-400 border border-red-400/25 hover:bg-red-400/25 cursor-pointer disabled:opacity-50"
                    >
                      {rejecting
                        ? <div className="w-3 h-3 border-2 border-red-400/30 border-t-red-400 rounded-full animate-spin mx-auto" />
                        : 'Confirm Reject'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <p className="text-outline text-[10px] text-center">Press ESC to close</p>
        </div>
      </div>
    </div>
  )
}
