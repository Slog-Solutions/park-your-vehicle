import React from "react";

export type BadgeVariant =
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "neutral"
  | "purple";

interface StatusBadgeProps {
  status: string;
  variant?: BadgeVariant;
  showDot?: boolean;
  pulse?: boolean;
}

const STATUS_VARIANT_MAP: Record<string, BadgeVariant> = {
  // Payment Statuses
  paid: "success",
  captured: "success",
  successful: "success",
  pending: "warning",
  authorized: "info",
  refunded: "purple",
  failed: "danger",
  cancelled: "danger",

  // Booking Statuses
  active: "info",
  accepted: "info",
  confirmed: "info",
  completed: "success",
  overdue: "danger",
  reserved: "warning",

  // User/Facility Statuses
  approved: "success",
  verified: "success",
  active_user: "success",
  pending_verification: "warning",
  pending_approval: "warning",
  rejected: "danger",
  blocked: "danger",
  disabled: "neutral",
  inactive: "neutral",
};

const VARIANT_STYLES: Record<
  BadgeVariant,
  { bg: string; text: string; border: string; dot: string }
> = {
  success: {
    bg: "bg-emerald-50 dark:bg-emerald-500/15",
    text: "text-emerald-700 dark:text-emerald-300",
    border: "border-emerald-200 dark:border-emerald-500/30",
    dot: "bg-emerald-500",
  },
  warning: {
    bg: "bg-amber-50 dark:bg-amber-500/15",
    text: "text-amber-700 dark:text-amber-300",
    border: "border-amber-200 dark:border-amber-500/30",
    dot: "bg-amber-500",
  },
  danger: {
    bg: "bg-rose-50 dark:bg-rose-500/15",
    text: "text-rose-700 dark:text-rose-300",
    border: "border-rose-200 dark:border-rose-500/30",
    dot: "bg-rose-500",
  },
  info: {
    bg: "bg-blue-50 dark:bg-blue-500/15",
    text: "text-blue-700 dark:text-blue-300",
    border: "border-blue-200 dark:border-blue-500/30",
    dot: "bg-blue-500",
  },
  purple: {
    bg: "bg-purple-50 dark:bg-purple-500/15",
    text: "text-purple-700 dark:text-purple-300",
    border: "border-purple-200 dark:border-purple-500/30",
    dot: "bg-purple-500",
  },
  neutral: {
    bg: "bg-gray-100 dark:bg-slate-800",
    text: "text-gray-700 dark:text-slate-300",
    border: "border-gray-200 dark:border-slate-700",
    dot: "bg-gray-500 dark:bg-slate-400",
  },
};

export default function StatusBadge({
  status,
  variant,
  showDot = true,
  pulse = false,
}: StatusBadgeProps) {
  const normalizedStatus = (status || "unknown").toString().toLowerCase().trim();
  const autoVariant = variant || STATUS_VARIANT_MAP[normalizedStatus] || "neutral";
  const styles = VARIANT_STYLES[autoVariant];

  const label = normalizedStatus
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${styles.bg} ${styles.text} ${styles.border} shrink-0`}
    >
      {showDot && (
        <span
          className={`w-1.5 h-1.5 rounded-full ${styles.dot} ${
            pulse ? "animate-pulse" : ""
          }`}
        />
      )}
      <span>{label}</span>
    </span>
  );
}
