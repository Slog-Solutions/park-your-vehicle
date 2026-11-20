import React, { useState } from "react";
import { MdWarningAmber, MdClose, MdCheckCircle } from "react-icons/md";

export interface ConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason?: string) => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "warning" | "purple";
  requireReason?: boolean;
  reasonPlaceholder?: string;
  isLoading?: boolean;
}

const VARIANT_STYLES: Record<
  string,
  { iconBg: string; iconColor: string; buttonBg: string; buttonHover: string }
> = {
  danger: {
    iconBg: "bg-rose-100 dark:bg-rose-500/20",
    iconColor: "text-rose-600 dark:text-rose-400",
    buttonBg: "bg-rose-600",
    buttonHover: "hover:bg-rose-700",
  },
  warning: {
    iconBg: "bg-amber-100 dark:bg-amber-500/20",
    iconColor: "text-amber-600 dark:text-amber-400",
    buttonBg: "bg-amber-600",
    buttonHover: "hover:bg-amber-700",
  },
  purple: {
    iconBg: "bg-purple-100 dark:bg-purple-500/20",
    iconColor: "text-purple-600 dark:text-purple-400",
    buttonBg: "bg-purple-600",
    buttonHover: "hover:bg-purple-700",
  },
};

export default function ConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm Action",
  cancelLabel = "Cancel",
  variant = "danger",
  requireReason = false,
  reasonPlaceholder = "Please provide a reason for this administrative action...",
  isLoading = false,
}: ConfirmationModalProps) {
  const [reason, setReason] = useState("");

  if (!isOpen) return null;

  const styles = VARIANT_STYLES[variant] || VARIANT_STYLES.danger;
  const isConfirmDisabled = isLoading || (requireReason && !reason.trim());

  const handleConfirm = () => {
    onConfirm(reason.trim());
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-gray-200 dark:border-slate-800 animate-in zoom-in-95 duration-150">
        {/* Header Bar */}
        <div className="p-6 pb-4 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-2xl ${styles.iconBg} ${styles.iconColor} flex items-center justify-center text-2xl shrink-0`}
            >
              <MdWarningAmber />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white leading-tight">
                {title}
              </h3>
              <p className="text-xs text-gray-500 dark:text-slate-400 font-medium mt-0.5">
                Administrative Confirmation
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 rounded-lg"
          >
            <MdClose className="text-xl" />
          </button>
        </div>

        {/* Content Body */}
        <div className="px-6 py-2 space-y-4">
          <p className="text-xs text-gray-600 dark:text-slate-300 leading-relaxed font-normal">
            {description}
          </p>

          {requireReason && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-700 dark:text-slate-200">
                Action Reason <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={reasonPlaceholder}
                className="w-full text-xs bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl p-3 text-gray-800 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:border-purple-500 focus:ring-2 focus:ring-purple-200 dark:focus:ring-purple-500/30 transition-all"
              />
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-6 pt-4 bg-gray-50/80 dark:bg-slate-800/70 border-t border-gray-200/80 dark:border-slate-800 flex items-center justify-end gap-3 mt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 dark:text-slate-300 hover:bg-gray-200/60 dark:hover:bg-slate-700 border border-gray-200 dark:border-slate-700 transition-colors"
          >
            {cancelLabel}
          </button>

          <button
            type="button"
            onClick={handleConfirm}
            disabled={isConfirmDisabled}
            className={`px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-2 transition-all ${
              styles.buttonBg
            } ${styles.buttonHover} ${
              isConfirmDisabled ? "opacity-50 cursor-not-allowed" : "shadow-md"
            }`}
          >
            {isLoading ? (
              <>
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                <span>Processing...</span>
              </>
            ) : (
              <>
                <MdCheckCircle className="text-base" />
                <span>{confirmLabel}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
