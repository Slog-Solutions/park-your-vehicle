import React, { useState } from "react";
import { authService } from "../services/auth.service";
import { useAuth } from "../context/AuthContext";
import { useRole } from "../context/RoleContext";
import { toast } from "react-toastify";

export default function RoleSelectionOverlay({ user }: { user: any }) {
  const { setUser, refreshUser } = useAuth();
  const { setRole } = useRole();
  const [selected, setSelected] = useState<"buyer" | "seller" | null>(null);
  const [loading, setLoading] = useState(false);

  const handleConfirm = async () => {
    if (!selected) {
      toast.warning("Please select a role first.");
      return;
    }
    setLoading(true);
    try {
      const res = await authService.selectRole(selected);
      if (res.success) {
        toast.success(`Role set to ${selected} permanently!`);
        // Sync context
        setRole(selected);
        if (setUser) {
          setUser({ ...user, role: selected });
        }
        await refreshUser?.();
      } else {
        toast.error(res.message || "Failed to set role.");
      }
    } catch (err: any) {
      console.error(err);
      const msg = err.response?.data?.message || err.message || "Something went wrong.";
      if (typeof msg === 'string' && msg.toLowerCase().includes("already been permanently set")) {
        // Backend already has role set — force refresh user state so overlay dismisses
        toast.info("Role has already been set.");
        await refreshUser?.();
      } else {
        toast.error(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-slate-950/80 backdrop-blur-xl animate-fade-in">
      {/* Background decorations */}
      <div className="absolute top-1/4 left-1/4 w-80 h-80 rounded-full bg-emerald-500/20 blur-[100px] animate-pulse pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full bg-red-500/20 blur-[100px] animate-pulse pointer-events-none" style={{ animationDelay: "1.5s" }} />

      <div className="relative w-full max-w-3xl p-6 sm:p-10 text-center transform scale-95 opacity-0 animate-slide-up bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl mx-4">
        {/* Title */}
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-none mb-3">
          Welcome to <span className="bg-gradient-to-r from-red-500 to-emerald-500 bg-clip-text text-transparent">ParkYourVehicles</span>!
        </h1>
        <p className="text-slate-400 text-sm sm:text-base max-w-lg mx-auto mb-8 sm:mb-10">
          To get started, please select your primary account type. This selection determines your dashboard view and is <strong className="text-slate-200">permanent</strong>.
        </p>

        {/* Roles Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8 sm:mb-10">
          {/* Buyer Card */}
          <button
            type="button"
            onClick={() => setSelected("buyer")}
            className={`group relative text-left p-6 sm:p-8 rounded-2xl border transition-all duration-300 transform hover:-translate-y-1 hover:shadow-xl ${selected === "buyer"
              ? "bg-red-950/40 border-red-500 shadow-red-950/30"
              : "bg-slate-900/50 border-slate-800 hover:border-slate-700"
              }`}
          >
            <div className={`w-12 h-12 rounded-xl mb-6 flex items-center justify-center transition-all ${selected === "buyer" ? "bg-red-500 text-white" : "bg-slate-800 text-slate-400 group-hover:bg-slate-700 group-hover:text-red-400"
              }`}>
              <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </div>
            <h3 className="text-xl font-bold text-white mb-2 group-hover:text-red-400 transition-colors">I want to Park</h3>
            <p className="text-slate-400 text-sm leading-relaxed">
              Find, book, and navigate to parking spaces in real-time. Manage your personal vehicles and track active sessions.
            </p>
            {selected === "buyer" && (
              <span className="absolute top-4 right-4 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
              </span>
            )}
          </button>

          {/* Seller Card */}
          <button
            type="button"
            onClick={() => setSelected("seller")}
            className={`group relative text-left p-6 sm:p-8 rounded-2xl border transition-all duration-300 transform hover:-translate-y-1 hover:shadow-xl ${selected === "seller"
              ? "bg-emerald-950/40 border-emerald-500 shadow-emerald-950/30"
              : "bg-slate-900/50 border-slate-800 hover:border-slate-700"
              }`}
          >
            <div className={`w-12 h-12 rounded-xl mb-6 flex items-center justify-center transition-all ${selected === "seller" ? "bg-emerald-500 text-white" : "bg-slate-800 text-slate-400 group-hover:bg-slate-700 group-hover:text-emerald-400"
              }`}>
              <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
            <h3 className="text-xl font-bold text-white mb-2 group-hover:text-emerald-400 transition-colors">I want to Host</h3>
            <p className="text-slate-400 text-sm leading-relaxed">
              Register empty spaces, plots, or garages. View incoming bookings on your dashboard and track monthly revenues.
            </p>
            {selected === "seller" && (
              <span className="absolute top-4 right-4 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
              </span>
            )}
          </button>
        </div>

        {/* Footer actions */}
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            disabled={!selected || loading}
            onClick={handleConfirm}
            className={`w-full max-w-xs py-3.5 px-6 rounded-xl font-bold text-white shadow-lg transition-all duration-300 transform active:scale-95 ${selected
              ? selected === "buyer"
                ? "bg-red-600 hover:bg-red-500 shadow-red-950/20"
                : "bg-emerald-600 hover:bg-emerald-500 shadow-emerald-950/20"
              : "bg-slate-800 text-slate-500 cursor-not-allowed"
              }`}
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Saving Choice...
              </span>
            ) : selected ? (
              `Confirm & Start as ${selected === "buyer" ? "Buyer" : "Seller"}`
            ) : (
              "Select a role to proceed"
            )}
          </button>
          <span className="text-xs text-slate-500 mt-2">
            * This selection cannot be changed once confirmed.
          </span>
        </div>
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideUp {
          from { transform: scale(0.95); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }
        .animate-fade-in {
          animation: fadeIn 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .animate-slide-up {
          animation: slideUp 0.4s cubic-bezier(0.34, 1.56, 0.64, 1) 0.1s forwards;
        }
      `}</style>
    </div>
  );
}
