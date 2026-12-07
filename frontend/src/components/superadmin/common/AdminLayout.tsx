import React, { useState, useEffect } from "react";
import AdminSidebar from "./AdminSidebar";
import { MdSearch, MdClose, MdPerson, MdPayment, MdLocalParking, MdConfirmationNumber, MdMailOutline } from "react-icons/md";

interface AdminLayoutProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  children: React.ReactNode;
}

export default function AdminLayout({ activeTab, setActiveTab, children }: AdminLayoutProps) {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('admin_sidebar_open') !== 'false';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const handleToggle = () => {
      setIsSidebarOpen((prev) => {
        const next = !prev;
        try { localStorage.setItem('admin_sidebar_open', String(next)); } catch {}
        return next;
      });
    };
    window.addEventListener('toggle_admin_sidebar', handleToggle);
    return () => window.removeEventListener('toggle_admin_sidebar', handleToggle);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    const handleAdminNavigate = (e: any) => {
      if (e.detail?.tab) {
        setActiveTab(e.detail.tab);
      }
    };
    window.addEventListener("admin_navigate", handleAdminNavigate);
    return () => window.removeEventListener("admin_navigate", handleAdminNavigate);
  }, [setActiveTab]);

  const handleSelectResult = (tab: string) => {
    setActiveTab(tab);
    setIsSearchOpen(false);
    setSearchQuery("");
  };

  return (
    <div className="admin-console flex min-h-screen bg-[#F8FAFC] dark:bg-slate-950 font-sans antialiased relative">
      {/* Permanent Enterprise Sidebar with Toggle */}
      {isSidebarOpen && (
        <AdminSidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onToggleCollapse={() => {
            setIsSidebarOpen(false);
            try { localStorage.setItem('admin_sidebar_open', 'false'); } catch {}
          }}
        />
      )}

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        {/* Content Area */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8 custom-scrollbar">
          <div className="w-full max-w-[1600px] mx-auto space-y-6">
            {children}
          </div>
        </main>
      </div>

      {/* Global Command Search Modal (Cmd/Ctrl+K) */}
      {isSearchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-xl border border-gray-200 dark:border-slate-800 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Search Input Bar */}
            <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-100 dark:border-slate-800">
              <MdSearch className="text-gray-400 dark:text-slate-400 text-2xl shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Payments, Users, Parkings, Bookings..."
                className="w-full text-sm text-gray-800 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-500 focus:outline-hidden bg-transparent"
              />
              <button
                type="button"
                onClick={() => setIsSearchOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 rounded-lg"
              >
                <MdClose className="text-xl" />
              </button>
            </div>

            {/* Search Suggestions & Quick Links */}
            <div className="p-4 space-y-3 max-h-96 overflow-y-auto">
              <div className="text-[11px] font-bold text-gray-400 dark:text-slate-500 uppercase tracking-wider px-2">
                Quick Navigation & Domains
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectResult("paymendetail")}
                  className="flex items-center gap-3 p-2.5 rounded-xl border border-gray-100 dark:border-slate-800 hover:border-purple-300 dark:hover:border-purple-500/50 hover:bg-purple-50/50 dark:hover:bg-purple-500/10 text-left transition-all group"
                >
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <MdPayment className="text-lg" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-gray-800 dark:text-slate-100">Payment Operations</div>
                    <div className="text-[10px] text-gray-400 dark:text-slate-400">Transactions, Webhooks, Refunds</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectResult("users")}
                  className="flex items-center gap-3 p-2.5 rounded-xl border border-gray-100 dark:border-slate-800 hover:border-purple-300 dark:hover:border-purple-500/50 hover:bg-purple-50/50 dark:hover:bg-purple-500/10 text-left transition-all group"
                >
                  <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <MdPerson className="text-lg" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-gray-800 dark:text-slate-100">User Management</div>
                    <div className="text-[10px] text-gray-400 dark:text-slate-400">All Users, KYC & Verification</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectResult("captains")}
                  className="flex items-center gap-3 p-2.5 rounded-xl border border-gray-100 dark:border-slate-800 hover:border-purple-300 dark:hover:border-purple-500/50 hover:bg-purple-50/50 dark:hover:bg-purple-500/10 text-left transition-all group"
                >
                  <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <MdLocalParking className="text-lg" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-gray-800 dark:text-slate-100">Captains & Owners</div>
                    <div className="text-[10px] text-gray-400 dark:text-slate-400">Verified Parking Captains</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectResult("sellervendorreport")}
                  className="flex items-center gap-3 p-2.5 rounded-xl border border-gray-100 dark:border-slate-800 hover:border-purple-300 dark:hover:border-purple-500/50 hover:bg-purple-50/50 dark:hover:bg-purple-500/10 text-left transition-all group"
                >
                  <div className="w-8 h-8 rounded-lg bg-purple-100 dark:bg-purple-500/15 text-purple-700 dark:text-purple-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <MdConfirmationNumber className="text-lg" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-gray-800 dark:text-slate-100">Seller & Vendor Reports</div>
                    <div className="text-[10px] text-gray-400 dark:text-slate-400">Vendor Revenue & Payout Settlement</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectResult("enquiries")}
                  className="flex items-center gap-3 p-2.5 rounded-xl border border-gray-100 dark:border-slate-800 hover:border-purple-300 dark:hover:border-purple-500/50 hover:bg-purple-50/50 dark:hover:bg-purple-500/10 text-left transition-all group col-span-2"
                >
                  <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <MdMailOutline className="text-lg" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-gray-800 dark:text-slate-100">Seller & Buyer Enquiries</div>
                    <div className="text-[10px] text-gray-400 dark:text-slate-400">Website enquiries & driver/seller issues</div>
                  </div>
                </button>
              </div>

              {searchQuery.trim() && (
                <div className="pt-2 border-t border-gray-100 dark:border-slate-800">
                  <p className="text-xs text-gray-500 dark:text-slate-400 px-2 py-1">
                    Searching for <span className="font-semibold text-gray-800 dark:text-slate-100">"{searchQuery}"</span> across backend records...
                  </p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-2 bg-gray-50 dark:bg-slate-800/80 border-t border-gray-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-gray-400 dark:text-slate-400">
              <span>Press <kbd className="px-1 py-0.5 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded text-gray-600 dark:text-slate-300">ESC</kbd> to close</span>
              <span>Enterprise Command Center</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
