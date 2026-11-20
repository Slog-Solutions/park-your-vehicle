import React, { useState } from "react";
import { 
  MdArrowUpward, 
  MdArrowDownward, 
  MdUnfoldMore, 
  MdChevronLeft, 
  MdChevronRight,
  MdViewColumn
} from "react-icons/md";

export interface ColumnDef<T> {
  header: string;
  accessorKey?: keyof T | string;
  cell?: (item: T, index: number) => React.ReactNode;
  sortable?: boolean;
  align?: "left" | "center" | "right";
  // Accepts a number for historical reasons (every call site in this
  // codebase passes e.g. `width: 150`), but note this value is spliced
  // into `className`, not a style — a raw number/pixel string here is a
  // no-op unless it happens to also be a valid Tailwind class. Widening
  // the type here only fixes the TS mismatch; it does not make numeric
  // widths actually apply.
  width?: string | number;
  hidden?: boolean;
}

export interface DataTableProps<T> {
  columns: ColumnDef<T>[];
  data: T[];
  isLoading?: boolean;
  emptyMessage?: string;
  onRowClick?: (item: T) => void;
  // Pagination
  currentPage?: number;
  totalPages?: number;
  totalCount?: number;
  pageSize?: number;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  // Sorting
  sortField?: string;
  sortOrder?: "asc" | "desc";
  onSortChange?: (field: string, order: "asc" | "desc") => void;
  // Bulk Selection
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  idAccessor?: (item: T) => string;
  // Optional totals/summary row, rendered as a pinned row below the body.
  // Called once per currently-visible column (so it stays correct as
  // columns are toggled via the picker above) — return null/undefined for
  // a column with no meaningful total (e.g. a text column like Customer).
  // Hidden automatically while loading or when there's no data.
  footerCell?: (col: ColumnDef<T>, idx: number) => React.ReactNode;
  // Label shown in the first cell of the footer row (only used when that
  // column itself has no footerCell content), e.g. "Totals (this page)".
  footerLabel?: string;
  // When true, omits outer border, shadow, and rounded corners so DataTable can be embedded seamlessly into a parent card
  borderless?: boolean;
}

export default function DataTable<T extends Record<string, any>>({
  columns: initialColumns,
  data,
  isLoading = false,
  emptyMessage = "No records found",
  onRowClick,
  currentPage = 1,
  totalPages = 1,
  totalCount,
  pageSize = 10,
  onPageChange,
  onPageSizeChange,
  sortField,
  sortOrder,
  onSortChange,
  selectedIds,
  onSelectionChange,
  idAccessor = (item) => item._id || item.id,
  footerCell,
  footerLabel = "Totals (this page)",
  borderless = false,
}: DataTableProps<T>) {
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    initialColumns.forEach((col, idx) => {
      init[col.header || idx.toString()] = !col.hidden;
    });
    return init;
  });

  const [showColumnPicker, setShowColumnPicker] = useState(false);

  const activeColumns = initialColumns.filter(
    (col, idx) => visibleColumns[col.header || idx.toString()] !== false
  );

  const handleHeaderClick = (col: ColumnDef<T>) => {
    if (!col.sortable || !col.accessorKey || !onSortChange) return;
    const field = String(col.accessorKey);
    const newOrder = sortField === field && sortOrder === "asc" ? "desc" : "asc";
    onSortChange(field, newOrder);
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!onSelectionChange) return;
    if (e.target.checked) {
      const allIds = data.map((item) => idAccessor(item)).filter(Boolean);
      onSelectionChange(allIds);
    } else {
      onSelectionChange([]);
    }
  };

  const handleSelectOne = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onSelectionChange || !selectedIds) return;
    if (selectedIds.includes(id)) {
      onSelectionChange(selectedIds.filter((i) => i !== id));
    } else {
      onSelectionChange([...selectedIds, id]);
    }
  };

  const allSelected =
    data.length > 0 &&
    selectedIds &&
    data.every((item) => selectedIds.includes(idAccessor(item)));

  return (
    <div className={`bg-white dark:bg-slate-900 flex flex-col ${borderless ? '' : 'border border-gray-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden'}`}>
      {/* Optional Table Toolbar (Column Picker) */}
      <div className="px-4 py-2 bg-gray-50/60 dark:bg-slate-800/60 border-b border-gray-200/80 dark:border-slate-800 flex items-center justify-between text-xs text-gray-500 dark:text-slate-400">
        <div>
          {totalCount !== undefined ? (
            <span>
              Showing <strong className="text-gray-800 dark:text-slate-100">{data.length}</strong> of{" "}
              <strong className="text-gray-800 dark:text-slate-100">{totalCount}</strong> records
            </span>
          ) : (
            <span>Displaying {data.length} items</span>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowColumnPicker(!showColumnPicker)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-gray-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-gray-600 dark:text-slate-300 transition-colors"
          >
            <MdViewColumn className="text-sm" />
            <span>Columns</span>
          </button>

          {showColumnPicker && (
            <div className="absolute right-0 mt-1.5 w-56 bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-gray-200 dark:border-slate-700 p-2 z-30">
              <div className="text-[10px] font-bold text-gray-400 dark:text-slate-500 uppercase tracking-wider px-2 py-1">
                Toggle Columns
              </div>
              <div className="space-y-1 max-h-72 overflow-y-auto">
                {initialColumns.map((col, idx) => {
                  const key = col.header || idx.toString();
                  const isVisible = visibleColumns[key] !== false;
                  return (
                    <label
                      key={key}
                      className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer text-xs text-gray-700 dark:text-slate-200"
                    >
                      <input
                        type="checkbox"
                        checked={isVisible}
                        onChange={(e) =>
                          setVisibleColumns((prev) => ({
                            ...prev,
                            [key]: e.target.checked,
                          }))
                        }
                        className="rounded text-purple-600 focus:ring-purple-500"
                      />
                      <span className="truncate">{col.header}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto min-h-[300px]">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-gray-50/80 dark:bg-slate-800/80 border-b border-gray-200 dark:border-slate-800 text-gray-600 dark:text-slate-300 text-xs font-bold uppercase tracking-wider">
              {onSelectionChange && (
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={handleSelectAll}
                    className="rounded text-purple-600 focus:ring-purple-500 cursor-pointer"
                  />
                </th>
              )}

              {activeColumns.map((col, idx) => {
                const isSorted = sortField && sortField === String(col.accessorKey);
                return (
                  <th
                    key={idx}
                    onClick={() => handleHeaderClick(col)}
                    className={`py-3.5 px-4 transition-colors ${
                      col.width ? col.width : ""
                    } ${
                      col.sortable
                        ? "cursor-pointer hover:bg-gray-100 dark:hover:bg-slate-800 hover:text-gray-900 dark:hover:text-white select-none"
                        : ""
                    } ${
                      col.align === "right"
                        ? "text-right"
                        : col.align === "center"
                        ? "text-center"
                        : "text-left"
                    }`}
                  >
                    <div
                      className={`inline-flex items-center gap-1.5 ${
                        col.align === "right"
                          ? "justify-end"
                          : col.align === "center"
                          ? "justify-center"
                          : "justify-start"
                      }`}
                    >
                      <span>{col.header}</span>
                      {col.sortable && (
                        <span className="text-gray-400 dark:text-slate-500">
                          {isSorted ? (
                            sortOrder === "asc" ? (
                              <MdArrowUpward className="text-purple-600 dark:text-purple-400 text-sm" />
                            ) : (
                              <MdArrowDownward className="text-purple-600 dark:text-purple-400 text-sm" />
                            )
                          ) : (
                            <MdUnfoldMore className="text-sm opacity-50" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-100 dark:divide-slate-800 text-sm text-gray-700 dark:text-slate-200">
            {isLoading ? (
              // Loading Skeletons
              Array.from({ length: pageSize || 5 }).map((_, idx) => (
                <tr key={idx} className="animate-pulse">
                  {onSelectionChange && (
                    <td className="py-4 px-4">
                      <div className="w-4 h-4 bg-gray-200 dark:bg-slate-800 rounded" />
                    </td>
                  )}
                  {activeColumns.map((_, cIdx) => (
                    <td key={cIdx} className="py-4 px-4">
                      <div className="h-4 bg-gray-200 dark:bg-slate-800 rounded w-full max-w-[140px]" />
                    </td>
                  ))}
                </tr>
              ))
            ) : data.length === 0 ? (
              // Empty State
              <tr>
                <td
                  colSpan={activeColumns.length + (onSelectionChange ? 1 : 0)}
                  className="py-16 text-center text-gray-400 dark:text-slate-500"
                >
                  <div className="flex flex-col items-center justify-center space-y-2">
                    <div className="w-12 h-12 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-400 dark:text-slate-400 text-xl">
                      📭
                    </div>
                    <p className="text-sm font-medium text-gray-500 dark:text-slate-300">{emptyMessage}</p>
                    <p className="text-xs text-gray-400 dark:text-slate-500">
                      Try adjusting your search query or reset active filters.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              // Data Rows
              data.map((item, rIdx) => {
                const id = idAccessor(item);
                const isSelected = selectedIds?.includes(id);

                return (
                  <tr
                    key={id || rIdx}
                    onClick={() => onRowClick && onRowClick(item)}
                    className={`transition-colors ${
                      onRowClick ? "cursor-pointer hover:bg-purple-50/40 dark:hover:bg-purple-500/10" : "hover:bg-gray-50/50 dark:hover:bg-slate-800/50"
                    } ${isSelected ? "bg-purple-50/70 dark:bg-purple-500/15" : ""}`}
                  >
                    {onSelectionChange && (
                      <td className="py-3.5 px-4" onClick={(e) => handleSelectOne(id, e)}>
                        <input
                          type="checkbox"
                          checked={isSelected || false}
                          onChange={() => {}}
                          className="rounded text-purple-600 focus:ring-purple-500 cursor-pointer"
                        />
                      </td>
                    )}

                    {activeColumns.map((col, cIdx) => {
                      let cellContent: React.ReactNode = "-";
                      if (col.cell) {
                        cellContent = col.cell(item, rIdx);
                      } else if (col.accessorKey) {
                        const val = item[col.accessorKey as string];
                        cellContent = val !== undefined && val !== null ? String(val) : "-";
                      }

                      return (
                        <td
                          key={cIdx}
                          className={`py-3.5 px-4 ${
                            col.align === "right"
                              ? "text-right"
                              : col.align === "center"
                              ? "text-center"
                              : "text-left"
                          }`}
                        >
                          {cellContent}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>

          {footerCell && !isLoading && data.length > 0 && (
            <tfoot>
              <tr className="bg-gray-100/90 dark:bg-slate-800/90 border-t-2 border-gray-300 dark:border-slate-700 text-xs font-bold text-gray-800 dark:text-slate-100 sticky bottom-0">
                {onSelectionChange && <td className="py-3 px-4" />}
                {activeColumns.map((col, idx) => {
                  const content = footerCell(col, idx);
                  return (
                    <td
                      key={idx}
                      className={`py-3 px-4 ${
                        col.align === "right"
                          ? "text-right"
                          : col.align === "center"
                          ? "text-center"
                          : "text-left"
                      }`}
                    >
                      {content ?? (idx === 0 ? footerLabel : "")}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Pagination Footer */}
      {(onPageChange || onPageSizeChange) && (
        <div className="px-4 py-3 bg-gray-50/80 dark:bg-slate-800/60 border-t border-gray-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-600 dark:text-slate-300">
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            {onPageSizeChange && (
              <select
                value={pageSize}
                onChange={(e) => onPageSizeChange(Number(e.target.value))}
                className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-8 py-1 text-gray-700 dark:text-slate-200 font-medium focus:outline-hidden focus:ring-2 focus:ring-purple-500"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span>
              Page <strong className="text-gray-800 dark:text-white">{currentPage}</strong> of{" "}
              <strong className="text-gray-800 dark:text-white">{totalPages || 1}</strong>
            </span>

            {onPageChange && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={currentPage <= 1 || isLoading}
                  onClick={() => onPageChange(currentPage - 1)}
                  className="p-1.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-gray-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  title="Previous Page"
                >
                  <MdChevronLeft className="text-base" />
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages || isLoading}
                  onClick={() => onPageChange(currentPage + 1)}
                  className="p-1.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-gray-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  title="Next Page"
                >
                  <MdChevronRight className="text-base" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
