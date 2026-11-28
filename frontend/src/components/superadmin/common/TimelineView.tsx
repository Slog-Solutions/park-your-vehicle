import React, { useState } from "react";
import { MdCheckCircle, MdError, MdInfo, MdAccessTime, MdCode } from "react-icons/md";

export interface TimelineItem {
  id: string;
  title: string;
  description?: string;
  timestamp: string | Date;
  status?: "success" | "warning" | "danger" | "info" | "neutral";
  metadata?: Record<string, any>;
  // Optional per-item icon (e.g. an order/payment/refund/invoice glyph) so
  // events can be told apart by TYPE, not only by status colour. Falls back
  // to the status icon below when omitted.
  icon?: React.ReactNode;
}

export interface TimelineViewProps {
  items: TimelineItem[];
  emptyMessage?: string;
}

const STATUS_ICONS: Record<string, React.ReactNode> = {
  success: <MdCheckCircle className="text-emerald-500 text-lg" />,
  warning: <MdAccessTime className="text-amber-500 text-lg" />,
  danger: <MdError className="text-rose-500 text-lg" />,
  info: <MdInfo className="text-blue-500 text-lg" />,
  neutral: <MdInfo className="text-gray-400 text-lg" />,
};

/** Turn a snake_case/camelCase metadata key into a readable label. */
function humanizeKey(key: string): string {
  return key
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function MetadataPanel({ metadata }: { metadata: Record<string, any> }) {
  const [showRaw, setShowRaw] = useState(false);
  const entries = Object.entries(metadata);

  return (
    <div className="mt-2.5 pt-2 border-t border-gray-200/60 dark:border-slate-700">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wide text-gray-400 dark:text-slate-500">Details</span>
        <button
          onClick={() => setShowRaw((v) => !v)}
          className="flex items-center gap-1 text-[10px] font-semibold text-gray-400 dark:text-slate-400 hover:text-gray-600 dark:hover:text-slate-200"
          type="button"
        >
          <MdCode className="text-xs" /> {showRaw ? "Hide raw" : "View raw"}
        </button>
      </div>

      {showRaw ? (
        <div className="bg-gray-900 dark:bg-slate-950 rounded-lg p-2.5 overflow-x-auto text-[11px] font-mono text-emerald-400 border border-slate-800">
          <pre>{JSON.stringify(metadata, null, 2)}</pre>
        </div>
      ) : (
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
          {entries.map(([key, value]) => (
            <div key={key} className="flex items-baseline justify-between gap-2 text-[11px]">
              <dt className="text-gray-500 dark:text-slate-400 font-medium shrink-0">{humanizeKey(key)}</dt>
              <dd className="text-gray-800 dark:text-slate-200 font-mono text-right truncate" title={String(value)}>
                {typeof value === "boolean" ? (value ? "Yes" : "No") : String(value)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export default function TimelineView({
  items,
  emptyMessage = "No timeline events recorded yet.",
}: TimelineViewProps) {
  if (!items || items.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-gray-400 italic">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-[2px] before:bg-gray-200 dark:before:bg-slate-700">
      {items.map((item) => {
        const icon = item.icon || STATUS_ICONS[item.status || "neutral"] || STATUS_ICONS.neutral;
        const formattedTime =
          typeof item.timestamp === "string"
            ? item.timestamp
            : item.timestamp instanceof Date
            ? item.timestamp.toLocaleString()
            : "-";

        return (
          <div key={item.id} className="relative group">
            {/* Timeline Node Icon */}
            <div className="absolute -left-6 top-0.5 w-5 h-5 rounded-full bg-white dark:bg-slate-900 flex items-center justify-center ring-4 ring-white dark:ring-slate-900 shadow-xs">
              {icon}
            </div>

            {/* Event Card */}
            <div className="bg-gray-50/70 dark:bg-slate-800/60 border border-gray-200/80 dark:border-slate-700 rounded-xl p-3.5 hover:bg-white dark:hover:bg-slate-800 hover:shadow-xs transition-all">
              <div className="flex items-start justify-between gap-2 mb-1">
                <span className="text-xs font-bold text-gray-900 dark:text-white">{item.title}</span>
                <span className="text-[11px] font-medium text-gray-500 dark:text-slate-400 shrink-0">
                  {formattedTime}
                </span>
              </div>

              {item.description && (
                <p className="text-xs text-gray-600 dark:text-slate-300 font-normal leading-relaxed">
                  {item.description}
                </p>
              )}

              {/* Structured metadata, with raw JSON available behind a toggle */}
              {item.metadata && Object.keys(item.metadata).length > 0 && (
                <MetadataPanel metadata={item.metadata} />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
