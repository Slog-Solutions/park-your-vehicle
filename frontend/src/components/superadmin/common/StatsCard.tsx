import React from "react";
import { MdTrendingUp, MdTrendingDown, MdTrendingFlat } from "react-icons/md";

export interface StatsCardProps {
  title: string;
  value: string | number;
  subValue?: string;
  icon: React.ReactNode;
  trend?: {
    value: number; // e.g. 12.5 for +12.5%, -4.2 for -4.2%
    label?: string; // e.g. "vs yesterday"
  };
  color?: "purple" | "emerald" | "blue" | "amber" | "red" | "indigo";
  onClick?: () => void;
  isActive?: boolean;
  isLoading?: boolean;
}

const COLOR_MAP: Record<string, { bg: string; text: string; ring: string }> = {
  purple: { bg: "bg-purple-50 dark:bg-purple-500/15", text: "text-purple-600 dark:text-purple-400", ring: "ring-purple-200 dark:ring-purple-500/30" },
  emerald: { bg: "bg-emerald-50 dark:bg-emerald-500/15", text: "text-emerald-600 dark:text-emerald-400", ring: "ring-emerald-200 dark:ring-emerald-500/30" },
  blue: { bg: "bg-blue-50 dark:bg-blue-500/15", text: "text-blue-600 dark:text-blue-400", ring: "ring-blue-200 dark:ring-blue-500/30" },
  amber: { bg: "bg-amber-50 dark:bg-amber-500/15", text: "text-amber-600 dark:text-amber-400", ring: "ring-amber-200 dark:ring-amber-500/30" },
  red: { bg: "bg-red-50 dark:bg-red-500/15", text: "text-red-600 dark:text-red-400", ring: "ring-red-200 dark:ring-red-500/30" },
  indigo: { bg: "bg-indigo-50 dark:bg-indigo-500/15", text: "text-indigo-600 dark:text-indigo-400", ring: "ring-indigo-200 dark:ring-indigo-500/30" },
};

export default function StatsCard({
  title,
  value,
  subValue,
  icon,
  trend,
  color = "purple",
  onClick,
  isActive = false,
  isLoading = false,
}: StatsCardProps) {
  const styles = COLOR_MAP[color] || COLOR_MAP.purple;

  if (isLoading) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl p-3 sm:p-3.5 border border-gray-200 dark:border-slate-800 shadow-xs animate-pulse flex flex-col justify-between min-h-[110px]">
        <div className="flex items-start justify-between gap-1 mb-2">
          <div className="h-3 bg-gray-200 dark:bg-slate-800 rounded w-16" />
          <div className="w-7 h-7 sm:w-7.5 sm:h-7.5 rounded-lg bg-gray-200 dark:bg-slate-800 shrink-0 -mr-1 sm:-mr-1.5" />
        </div>
        <div>
          <div className="h-6 bg-gray-200 dark:bg-slate-800 rounded w-20 mb-1" />
          <div className="h-2.5 bg-gray-200 dark:bg-slate-800 rounded w-14" />
        </div>
      </div>
    );
  }

  const isPositiveTrend = trend && trend.value > 0;
  const isNegativeTrend = trend && trend.value < 0;

  return (
    <div
      onClick={onClick}
      className={`bg-white dark:bg-slate-900 rounded-xl p-3 sm:p-3.5 border transition-all duration-200 flex flex-col justify-between min-h-[110px] ${onClick ? "cursor-pointer hover:shadow-md hover:-translate-y-0.5" : ""
        } ${isActive
          ? "border-purple-500 ring-2 ring-purple-500/20 shadow-md bg-purple-50/10 dark:bg-purple-500/10"
          : "border-gray-200 dark:border-slate-800 shadow-2xs hover:border-gray-300 dark:hover:border-slate-700"
        }`}
    >
      <div>
        <div className="flex items-start justify-between gap-1 mb-2">
          <span className="text-[10px] font-bold text-gray-500 dark:text-slate-400 uppercase tracking-tight leading-tight line-clamp-3 flex-1 min-w-0 pr-0.5">
            {title}
          </span>
          <div
            className={`w-7 h-7 sm:w-7.5 sm:h-7.5 rounded-lg ${styles.bg} ${styles.text} flex items-center justify-center text-sm shrink-0 shadow-2xs -mr-1 sm:-mr-1.5`}
          >
            {icon}
          </div>
        </div>

        <div className="flex items-baseline justify-between gap-1 flex-wrap">
          <div className="text-lg sm:text-xl xl:text-[22px] font-black text-gray-900 dark:text-white tracking-tight whitespace-nowrap overflow-hidden text-ellipsis">
            {value}
          </div>

          {trend && (
            <div
              className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-bold shrink-0 ${isPositiveTrend
                  ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30"
                  : isNegativeTrend
                    ? "bg-red-50 dark:bg-rose-500/15 text-red-700 dark:text-rose-400 border border-red-200 dark:border-rose-500/30"
                    : "bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300"
                }`}
            >
              {isPositiveTrend ? (
                <MdTrendingUp className="text-[10px]" />
              ) : isNegativeTrend ? (
                <MdTrendingDown className="text-[10px]" />
              ) : (
                <MdTrendingFlat className="text-[10px]" />
              )}
              <span>
                {isPositiveTrend ? "+" : ""}
                {trend.value}%
              </span>
            </div>
          )}
        </div>
      </div>

      {(subValue || trend?.label) && (
        <div className="mt-2 pt-1.5 border-t border-gray-100 dark:border-slate-800 flex items-center justify-between text-[10px] text-gray-400 dark:text-slate-400 font-medium leading-tight">
          <span className="line-clamp-2">{subValue}</span>
          {trend?.label && <span className="text-gray-400 dark:text-slate-500 shrink-0 ml-1">{trend.label}</span>}
        </div>
      )}
    </div>
  );
}

export function KPIGrid({
  children,
  cols,
  className = "",
}: {
  children: React.ReactNode;
  cols?: 4 | 5 | 6 | 7 | 8;
  className?: string;
}) {
  const colClass =
    cols === 4
      ? "grid-cols-2 md:grid-cols-4"
      : cols === 5
      ? "grid-cols-2 md:grid-cols-3 lg:grid-cols-5"
      : cols === 6
      ? "grid-cols-2 md:grid-cols-3 lg:grid-cols-6"
      : cols === 8
      ? "grid-cols-2 sm:grid-cols-4 xl:grid-cols-8"
      : "grid-cols-2 md:grid-cols-4 lg:grid-cols-7";

  return (
    <div className={`grid ${colClass} ${className} gap-2.5 w-full`}>
      {children}
    </div>
  );
}
