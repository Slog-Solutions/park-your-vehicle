import React, { useState } from "react";
import { MdFilterList, MdRefresh, MdClose } from "react-icons/md";

export interface FilterOption {
  label: string;
  value: string;
}

export interface FilterField {
  key: string;
  label: string;
  type: "select" | "date" | "text" | "number";
  options?: FilterOption[];
  placeholder?: string;
}

export interface FilterPanelProps {
  fields: FilterField[];
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
  onReset: () => void;
  isOpenDefault?: boolean;
}

export default function FilterPanel({
  fields,
  values,
  onChange,
  onReset,
  isOpenDefault = true,
}: FilterPanelProps) {
  const [isOpen, setIsOpen] = useState(isOpenDefault);

  const handleFieldChange = (key: string, val: string) => {
    onChange({
      ...values,
      [key]: val,
    });
  };

  const activeCount = Object.values(values).filter((v) => v && v !== "all" && v !== "").length;

  return (
    <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-2xs overflow-hidden transition-all">
      {/* Header Bar */}
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="px-4 py-3 bg-gray-50/60 dark:bg-slate-800/60 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-800 select-none"
      >
        <div className="flex items-center gap-2">
          <MdFilterList className="text-purple-600 dark:text-purple-400 text-base" />
          <span className="text-xs font-bold text-gray-800 dark:text-slate-100 uppercase tracking-wider">
            Advanced Filters
          </span>
          {activeCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300 text-[10px] font-extrabold">
              {activeCount} Active
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {activeCount > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onReset();
              }}
              className="flex items-center gap-1 text-[11px] font-semibold text-gray-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-rose-400 px-2 py-0.5 rounded hover:bg-red-50 dark:hover:bg-rose-500/10 transition-colors"
            >
              <MdRefresh className="text-sm" />
              <span>Reset all</span>
            </button>
          )}
          <span className="text-xs text-gray-400 dark:text-slate-500 font-medium">
            {isOpen ? "Hide" : "Show"}
          </span>
        </div>
      </div>

      {/* Filter Input Grid */}
      {isOpen && (
        <div className="p-4 bg-white dark:bg-slate-900 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {fields.map((field) => {
            const currentValue = values[field.key] || "";

            return (
              <div key={field.key} className="flex flex-col space-y-1.5">
                <label className="text-xs font-semibold text-gray-600 dark:text-slate-300 truncate">
                  {field.label}
                </label>

                {field.type === "select" ? (
                  <select
                    value={currentValue}
                    onChange={(e) => handleFieldChange(field.key, e.target.value)}
                    className="w-full text-xs bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-gray-700 dark:text-slate-100 font-medium focus:bg-white dark:focus:bg-slate-800 focus:border-purple-500 focus:ring-2 focus:ring-purple-200 dark:focus:ring-purple-500/30 transition-all"
                  >
                    <option value="">All {field.label}</option>
                    {field.options?.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                ) : field.type === "date" ? (
                  <input
                    type="date"
                    value={currentValue}
                    onChange={(e) => handleFieldChange(field.key, e.target.value)}
                    className="w-full text-xs bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-gray-700 dark:text-slate-100 font-medium focus:bg-white dark:focus:bg-slate-800 focus:border-purple-500 focus:ring-2 focus:ring-purple-200 dark:focus:ring-purple-500/30 transition-all"
                  />
                ) : (
                  <input
                    type={field.type === "number" ? "number" : "text"}
                    value={currentValue}
                    placeholder={field.placeholder || `Filter by ${field.label}...`}
                    onChange={(e) => handleFieldChange(field.key, e.target.value)}
                    className="w-full text-xs bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-gray-700 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-500 font-medium focus:bg-white dark:focus:bg-slate-800 focus:border-purple-500 focus:ring-2 focus:ring-purple-200 dark:focus:ring-purple-500/30 transition-all"
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
