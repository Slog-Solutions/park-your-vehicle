import React, { useState, useEffect } from "react";
import { 
  MdSearch, 
  MdNotificationsNone, 
  MdOutlineDarkMode, 
  MdOutlineLightMode,
  MdLogout,
  MdSecurity
} from "react-icons/md";
import AdminBreadcrumb from "./AdminBreadcrumb";
import { useAuth } from "../../../context/AuthContext";

interface AdminTopbarProps {
  onOpenSearch: () => void;
  onToggleSidebar?: () => void;
}

export default function AdminTopbar({ onOpenSearch }: AdminTopbarProps) {
  const { user, logout } = useAuth() as any;
  const [isDark, setIsDark] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [notificationsCount] = useState(3); // active alerts badge

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        onOpenSearch();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onOpenSearch]);

  const toggleTheme = () => {
    setIsDark(!isDark);
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-gray-200 px-6 py-3 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
      {/* Left: Breadcrumbs */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md text-[10px] font-bold uppercase tracking-wider">
          <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
          Production
        </div>
        <div className="hidden sm:block h-4 w-[1px] bg-gray-200" />
        <div className="min-w-0 overflow-hidden">
          <AdminBreadcrumb />
        </div>
      </div>

      {/* Right: Quick Action Controls */}
      <div className="flex items-center gap-3 self-end md:self-auto">
        {/* Search Modal Trigger */}
        <button
          onClick={onOpenSearch}
          className="flex items-center gap-2 bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-500 hover:text-gray-700 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 group w-48 sm:w-64 justify-between"
          title="Search anything (Cmd/Ctrl + K)"
        >
          <div className="flex items-center gap-2 truncate">
            <MdSearch className="text-gray-400 group-hover:text-gray-600 text-base shrink-0" />
            <span className="truncate">Search records...</span>
          </div>
          <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold text-gray-500 bg-white border border-gray-200 rounded shadow-2xs">
            ⌘K
          </kbd>
        </button>

        {/* Notifications Bell
        <button
          type="button"
          className="relative p-2 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"
          title="Notifications"
        >
          <MdNotificationsNone className="text-xl" />
          {notificationsCount > 0 && (
            <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full ring-2 ring-white" />
          )}
        </button> */}

        {/* Theme switcher (ui placeholder) */}
        <button
          type="button"
          onClick={toggleTheme}
          className="p-2 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"
          title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
        >
          {isDark ? <MdOutlineLightMode className="text-xl text-amber-500" /> : <MdOutlineDarkMode className="text-xl" />}
        </button>

        <div className="h-5 w-[1px] bg-gray-200" />

        {/* Admin Profile Dropdown */}
        <div className="relative">
          <button
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="flex items-center gap-2.5 pl-2 pr-1.5 py-1 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
          >
            <div className="w-7 h-7 rounded-full bg-linear-to-tr from-purple-600 to-indigo-600 text-white font-bold text-xs flex items-center justify-center shadow-xs">
              {user?.name ? user.name.charAt(0).toUpperCase() : "S"}
            </div>
            <div className="hidden lg:flex flex-col text-left">
              <span className="text-xs font-semibold text-gray-800 leading-tight">
                {user?.name || "Enterprise Admin"}
              </span>
              <span className="text-[10px] text-purple-600 font-medium leading-tight">
                {user?.isSuperAdmin ? "Super Admin" : "Seller Admin"}
              </span>
            </div>
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 mt-2 w-52 bg-white rounded-xl shadow-xl border border-gray-100 py-1.5 z-50">
              <div className="px-3.5 py-2 border-b border-gray-100">
                <p className="text-xs font-semibold text-gray-800">{user?.name || "Administrator"}</p>
                <p className="text-[11px] text-gray-500 truncate">{user?.email || "admin@slogsolutions.com"}</p>
              </div>
              <div className="py-1">
                <div className="px-3.5 py-1.5 flex items-center gap-2 text-xs text-gray-600">
                  <MdSecurity className="text-purple-600 text-sm" />
                  <span>Role: Enterprise Seller</span>
                </div>
              </div>
              <div className="border-t border-gray-100 mt-1 pt-1">
                <button
                  onClick={logout}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 flex items-center gap-2 transition-colors"
                >
                  <MdLogout className="text-sm" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
