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
  purple: { bg: "bg-purple-50", text: "text-purple-600", ring: "ring-purple-200" },
  emerald: { bg: "bg-emerald-50", text: "text-emerald-600", ring: "ring-emerald-200" },
  blue: { bg: "bg-blue-50", text: "text-blue-600", ring: "ring-blue-200" },
  amber: { bg: "bg-amber-50", text: "text-amber-600", ring: "ring-amber-200" },
  red: { bg: "bg-red-50", text: "text-red-600", ring: "ring-red-200" },
  indigo: { bg: "bg-indigo-50", text: "text-indigo-600", ring: "ring-indigo-200" },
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
      <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-xs animate-pulse">
        <div className="flex items-center justify-between mb-4">
          <div className="h-4 bg-gray-200 rounded w-24" />
          <div className="w-10 h-10 rounded-xl bg-gray-200" />
        </div>
        <div className="h-8 bg-gray-200 rounded w-32 mb-2" />
        <div className="h-3 bg-gray-200 rounded w-20" />
      </div>
    );
  }

  const isPositiveTrend = trend && trend.value > 0;
  const isNegativeTrend = trend && trend.value < 0;

  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-2xl p-5 border transition-all duration-200 relative overflow-hidden ${
        onClick ? "cursor-pointer hover:shadow-md hover:-translate-y-0.5" : ""
      } ${
        isActive
          ? "border-purple-500 ring-2 ring-purple-500/20 shadow-md bg-purple-50/10"
          : "border-gray-200 shadow-2xs hover:border-gray-300"
      }`}
    >
      <div className="flex items-center justify-between gap-3 mb-3">
        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider truncate">
          {title}
        </span>
        <div
          className={`w-10 h-10 rounded-xl ${styles.bg} ${styles.text} flex items-center justify-center text-xl shrink-0 transition-transform group-hover:scale-105`}
        >
          {icon}
        </div>
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <div className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
          {value}
        </div>

        {trend && (
          <div
            className={`flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold ${
              isPositiveTrend
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                : isNegativeTrend
                ? "bg-red-50 text-red-700 border border-red-200"
                : "bg-gray-100 text-gray-700"
            }`}
          >
            {isPositiveTrend ? (
              <MdTrendingUp className="text-sm" />
            ) : isNegativeTrend ? (
              <MdTrendingDown className="text-sm" />
            ) : (
              <MdTrendingFlat className="text-sm" />
            )}
            <span>
              {isPositiveTrend ? "+" : ""}
              {trend.value}%
            </span>
          </div>
        )}
      </div>

      {(subValue || trend?.label) && (
        <div className="mt-2 flex items-center justify-between text-xs text-gray-500 font-medium">
          <span>{subValue}</span>
          {trend?.label && <span className="text-gray-400">{trend.label}</span>}
        </div>
      )}
    </div>
  );
}

export function KPIGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {children}
    </div>
  );
}
