import React, { useState } from "react";
import { 
  MdSearch, 
  MdRefresh, 
  MdFileDownload, 
  MdTableChart, 
  MdPictureAsPdf, 
  MdClose 
} from "react-icons/md";

export interface SearchToolbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  searchPlaceholder?: string;
  onRefresh?: () => void;
  isLoading?: boolean;
  onExportCsv?: () => void;
  onExportExcel?: () => void;
  onExportPdf?: () => void;
  extraActions?: React.ReactNode;
}

export default function SearchToolbar({
  searchQuery,
  onSearchChange,
  searchPlaceholder = "Search by ID, name, email, vehicle...",
  onRefresh,
  isLoading = false,
  onExportCsv,
  onExportExcel,
  onExportPdf,
  extraActions,
}: SearchToolbarProps) {
  const [showExportMenu, setShowExportMenu] = useState(false);

  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-gray-200 shadow-2xs">
      {/* Left: Search Bar */}
      <div className="relative flex-1 max-w-md">
        <MdSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-lg" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          className="w-full text-xs pl-9 pr-8 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-800 placeholder-gray-400 font-medium focus:bg-white focus:border-purple-500 focus:ring-2 focus:ring-purple-200 transition-all"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-gray-400 hover:text-gray-600 rounded-full"
            title="Clear search"
          >
            <MdClose className="text-sm" />
          </button>
        )}
      </div>

      {/* Right: Actions (Refresh, Export, Extra) */}
      <div className="flex items-center justify-end gap-2 flex-wrap sm:flex-nowrap">
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3 py-2 bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-700 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50"
            title="Refresh Data"
          >
            <MdRefresh className={`text-base ${isLoading ? "animate-spin text-purple-600" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        )}

        {(onExportCsv || onExportExcel || onExportPdf) && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-700 rounded-xl text-xs font-semibold transition-colors"
            >
              <MdFileDownload className="text-base" />
              <span>Export</span>
            </button>

            {showExportMenu && (
              <div className="absolute right-0 mt-1.5 w-44 bg-white rounded-xl shadow-xl border border-gray-200 py-1.5 z-40">
                <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-3 py-1">
                  Export Format
                </div>

                {onExportCsv && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      onExportCsv();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <MdTableChart className="text-emerald-600 text-sm" />
                    <span>Export CSV</span>
                  </button>
                )}

                {onExportExcel && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      onExportExcel();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <MdTableChart className="text-blue-600 text-sm" />
                    <span>Export Excel (.xlsx)</span>
                  </button>
                )}

                {onExportPdf && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      onExportPdf();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <MdPictureAsPdf className="text-red-600 text-sm" />
                    <span>Export PDF Report</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {extraActions && <div className="flex items-center gap-2">{extraActions}</div>}
      </div>
    </div>
  );
}
