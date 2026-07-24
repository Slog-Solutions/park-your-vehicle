import React from 'react';

export type StatusT =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'confirmed'
  | 'active'
  | 'completed'
  | 'cancelled'
  | 'overdue';

interface BookingStatusBadgeProps {
  status: StatusT;
  isPass?: boolean;
}

const STATUS_CONFIG: Record<StatusT, { label: string; bg: string; text: string; border: string }> = {
  pending:   { label: 'Pending',   bg: 'bg-amber-50',   text: 'text-amber-700',   border: 'border-amber-200' },
  accepted:  { label: 'Confirmed', bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  confirmed: { label: 'Confirmed', bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  active:    { label: 'Active',    bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-300' },
  completed: { label: 'Completed', bg: 'bg-slate-100',  text: 'text-slate-700',   border: 'border-slate-200' },
  rejected:  { label: 'Rejected',  bg: 'bg-rose-50',    text: 'text-rose-700',    border: 'border-rose-200' },
  cancelled: { label: 'Cancelled', bg: 'bg-rose-50',    text: 'text-rose-700',    border: 'border-rose-200' },
  overdue:   { label: 'Overdue',   bg: 'bg-red-100',    text: 'text-red-800',     border: 'border-red-300' },
};

export const BookingStatusBadge: React.FC<BookingStatusBadgeProps> = ({ status, isPass }) => {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.pending;

  return (
    <div className="flex items-center gap-1.5">
      {isPass && (
        <span className="px-2.5 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-black uppercase tracking-wider">
          🎫 Pass
        </span>
      )}
      <span
        className={`px-2.5 py-1 rounded-full ${cfg.bg} ${cfg.text} ${cfg.border} border text-[10px] font-black uppercase tracking-wider`}
      >
        {cfg.label}
      </span>
    </div>
  );
};

export default BookingStatusBadge;
