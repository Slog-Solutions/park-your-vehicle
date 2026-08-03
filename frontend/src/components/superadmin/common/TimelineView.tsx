import React from "react";
import { MdCheckCircle, MdError, MdInfo, MdAccessTime } from "react-icons/md";

export interface TimelineItem {
  id: string;
  title: string;
  description?: string;
  timestamp: string | Date;
  status?: "success" | "warning" | "danger" | "info" | "neutral";
  metadata?: Record<string, any>;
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
    <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-[2px] before:bg-gray-200">
      {items.map((item) => {
        const icon = STATUS_ICONS[item.status || "neutral"] || STATUS_ICONS.neutral;
        const formattedTime =
          typeof item.timestamp === "string"
            ? item.timestamp
            : item.timestamp instanceof Date
            ? item.timestamp.toLocaleString()
            : "-";

        return (
          <div key={item.id} className="relative group">
            {/* Timeline Node Icon */}
            <div className="absolute -left-6 top-0.5 w-5 h-5 rounded-full bg-white flex items-center justify-center ring-4 ring-white shadow-xs">
              {icon}
            </div>

            {/* Event Card */}
            <div className="bg-gray-50/70 border border-gray-200/80 rounded-xl p-3.5 hover:bg-white hover:shadow-xs transition-all">
              <div className="flex items-start justify-between gap-2 mb-1">
                <span className="text-xs font-bold text-gray-900">{item.title}</span>
                <span className="text-[11px] font-medium text-gray-500 shrink-0">
                  {formattedTime}
                </span>
              </div>

              {item.description && (
                <p className="text-xs text-gray-600 font-normal leading-relaxed">
                  {item.description}
                </p>
              )}

              {/* Optional JSON metadata inspection */}
              {item.metadata && Object.keys(item.metadata).length > 0 && (
                <div className="mt-2.5 pt-2 border-t border-gray-200/60">
                  <div className="bg-gray-900 rounded-lg p-2.5 overflow-x-auto text-[11px] font-mono text-emerald-400">
                    <pre>{JSON.stringify(item.metadata, null, 2)}</pre>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
