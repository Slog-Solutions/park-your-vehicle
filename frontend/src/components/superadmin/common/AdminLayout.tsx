import React, { useState } from "react";
import AdminSidebar from "./AdminSidebar";
import AdminTopbar from "./AdminTopbar";
import { MdSearch, MdClose, MdPerson, MdPayment, MdLocalParking, MdConfirmationNumber } from "react-icons/md";

interface AdminLayoutProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  children: React.ReactNode;
}

export default function AdminLayout({ activeTab, setActiveTab, children }: AdminLayoutProps) {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const handleSelectResult = (tab: string) => {
    setActiveTab(tab);
    setIsSearchOpen(false);
    setSearchQuery("");
  };

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] font-sans antialiased">
      {/* Permanent Enterprise Sidebar */}
      <AdminSidebar activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Enterprise Topbar */}
        <AdminTopbar onOpenSearch={() => setIsSearchOpen(true)} />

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
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl border border-gray-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Search Input Bar */}
            <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-100">
              <MdSearch className="text-gray-400 text-2xl shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Payments, Users, Parkings, Bookings..."
                className="w-full text-sm text-gray-800 placeholder-gray-400 focus:outline-hidden bg-transparent"
              />
              <button
                type="button"
                onClick={() => setIsSearchOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <MdClose className="text-xl" />
              </button>
            </div>

            {/* Search Suggestions & Quick Links */}
            <div className="p-4 space-y-3 max-h-96 overflow-y-auto">
              <div className="text-[11px] font-bold text-gray-400 uppercase tracking-wider px-2">
                Quick Navigation & Domains
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectResult("paymendetail")}
                  className="flex items-center gap-3 p-2.5 rounded-xl border border-gray-100 hover:border-purple-300 hover:bg-purple-50/50 text-left transition-all group"
                >
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <MdPayment className="text-lg" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-gray-800">Payment Operations</div>
                    <div className="text-[10px] text-gray-400">Transactions, Webhooks, Refunds</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectResult("users")}
                  className="flex items-center gap-3 p-2.5 rounded-xl border border-gray-100 hover:border-purple-300 hover:bg-purple-50/50 text-left transition-all group"
                >
                  <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <MdPerson className="text-lg" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-gray-800">User Management</div>
                    <div className="text-[10px] text-gray-400">All Users, KYC & Verification</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectResult("captains")}
                  className="flex items-center gap-3 p-2.5 rounded-xl border border-gray-100 hover:border-purple-300 hover:bg-purple-50/50 text-left transition-all group"
                >
                  <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <MdLocalParking className="text-lg" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-gray-800">Captains & Owners</div>
                    <div className="text-[10px] text-gray-400">Verified Parking Captains</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectResult("sellervendorreport")}
                  className="flex items-center gap-3 p-2.5 rounded-xl border border-gray-100 hover:border-purple-300 hover:bg-purple-50/50 text-left transition-all group"
                >
                  <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <MdConfirmationNumber className="text-lg" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-gray-800">Seller & Vendor Reports</div>
                    <div className="text-[10px] text-gray-400">Vendor Revenue & Payout Settlement</div>
                  </div>
                </button>
              </div>

              {searchQuery.trim() && (
                <div className="pt-2 border-t border-gray-100">
                  <p className="text-xs text-gray-500 px-2 py-1">
                    Searching for <span className="font-semibold text-gray-800">"{searchQuery}"</span> across backend records...
                  </p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-2 bg-gray-50 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-400">
              <span>Press <kbd className="px-1 py-0.5 bg-white border border-gray-200 rounded text-gray-600">ESC</kbd> to close</span>
              <span>Enterprise Command Center</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
