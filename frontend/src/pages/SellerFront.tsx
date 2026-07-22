import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  FaWalking,
  FaClipboardList,
  FaUserAstronaut,
  FaTicketAlt,
  FaChartLine,
  FaPlusCircle,
  FaBuilding,
  FaHeadset,
  FaBell,
  FaArrowRight,
  FaParking,
} from "react-icons/fa";

/* ─── Animated counter hook ─── */
function useCountUp(target: number, durationMs = 1200) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let start = 0;
    const step = target / (durationMs / 16);
    const id = setInterval(() => {
      start += step;
      if (start >= target) { setValue(target); clearInterval(id); }
      else setValue(Math.round(start));
    }, 16);
    return () => clearInterval(id);
  }, [target, durationMs]);
  return value;
}

/* ─── Quick-action card config ─── */
const quickActions = [
  { icon: FaWalking,       label: "Walk-In\nBooking",    page: "walkin-booking", gradient: "from-blue-500 to-blue-600",   bg: "bg-blue-50",   ring: "ring-blue-200/60"   },
  { icon: FaClipboardList, label: "Walk-In\nList",        page: "walkin-list",    gradient: "from-emerald-500 to-emerald-600", bg: "bg-emerald-50", ring: "ring-emerald-200/60" },
  { icon: FaUserAstronaut, label: "Parking\nRequests",    page: "requests",       gradient: "from-orange-500 to-orange-600",  bg: "bg-orange-50",  ring: "ring-orange-200/60"  },
  { icon: FaTicketAlt,     label: "Your\nPasses",         page: "your-pass",      gradient: "from-violet-500 to-violet-600",  bg: "bg-violet-50",  ring: "ring-violet-200/60"  },
  { icon: FaChartLine,     label: "Dashboard",            page: "dashboard",      gradient: "from-amber-500 to-amber-600",    bg: "bg-amber-50",   ring: "ring-amber-200/60"   },
  { icon: FaPlusCircle,    label: "Register\nSpace",      page: "register",       gradient: "from-cyan-500 to-cyan-600",      bg: "bg-cyan-50",    ring: "ring-cyan-200/60"    },
  { icon: FaBuilding,      label: "My\nSpaces",           page: "spaces",         gradient: "from-indigo-500 to-indigo-600",  bg: "bg-indigo-50",  ring: "ring-indigo-200/60"  },
  { icon: FaHeadset,       label: "Support",              page: "support",        gradient: "from-rose-500 to-rose-600",      bg: "bg-rose-50",    ring: "ring-rose-200/60"    },
] as const;

const SellerFront: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const go = (page: string) => navigate("/dashboard", { state: { page } });

  /* Animated stat counters */
  const occupancy  = useCountUp(85, 1400);
  const revenue    = useCountUp(1240, 1600);
  const activeSlots = useCountUp(18, 1000);

  /* Time-aware greeting */
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : "Good Evening";

  /* Extract first name */
  const firstName = (user?.name || "Partner").split(" ")[0];

  return (
    <div
      className="min-h-screen flex flex-col bg-gradient-to-b from-slate-50 to-slate-100/60"
      style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', sans-serif" }}
    >
      {/* ═══════════════════════════════════════════════
          HEADER — Immersive gradient with glassmorphism
         ═══════════════════════════════════════════════ */}
      <div className="relative overflow-hidden text-white shrink-0">
        {/* Background gradient layers */}
        <div className="absolute inset-0 bg-gradient-to-br from-[#0d5c56] via-[#0f766e] to-[#14b8a6]" />
        {/* Decorative SVG mesh */}
        <svg className="absolute inset-0 w-full h-full opacity-[0.07]" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="white" strokeWidth="0.5"/>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid)" />
        </svg>
        {/* Floating orbs */}
        <div className="absolute -top-10 -right-10 w-60 h-60 rounded-full bg-white/[0.06] blur-2xl" />
        <div className="absolute bottom-0 left-[-40px] w-44 h-44 rounded-full bg-teal-300/[0.08] blur-xl" />
        <div className="absolute top-20 right-16 w-20 h-20 rounded-full bg-emerald-200/[0.07] blur-lg seller-anim-float" />

        {/* Content */}
        <div className="relative z-10 px-6 pt-14 pb-20">
          {/* Top bar: Logo + Bell */}
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-sm flex items-center justify-center border border-white/10">
                <FaParking className="text-white text-sm" />
              </div>
              <span className="text-xs font-extrabold tracking-[0.2em] uppercase text-white/70">PROVIDER PORTAL</span>
            </div>
            <button
              onClick={() => go("requests")}
              className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-sm flex items-center justify-center border border-white/10 hover:bg-white/20 transition relative"
            >
              <FaBell className="text-white/80 text-sm" />
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 rounded-full text-[9px] font-extrabold flex items-center justify-center border-2 border-teal-700">3</span>
            </button>
          </div>

          {/* Greeting */}
          <div className="seller-anim-fade-up">
            <p className="text-teal-200/70 text-xs font-bold tracking-wide uppercase">{greeting}</p>
            <h1 className="text-[28px] font-black tracking-tight leading-tight mt-1">
              {firstName} 👋
            </h1>
            <p className="text-white/50 text-[13px] font-medium mt-2 leading-relaxed max-w-[260px]">
              Manage your parking operations, track earnings, and grow your business.
            </p>
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════
          STATS — Glassmorphic floating metric cards
         ═══════════════════════════════════════════════ */}
      <div className="px-5 -mt-10 relative z-20 shrink-0 seller-anim-fade-up seller-anim-delay-1">
        <div className="bg-white/90 backdrop-blur-xl rounded-[22px] p-1.5 shadow-lg shadow-slate-200/60 border border-white ring-1 ring-slate-100">
          <div className="grid grid-cols-3 gap-1.5">
            {/* Occupancy */}
            <div className="flex flex-col items-center justify-center py-4 px-2 rounded-[18px] bg-gradient-to-b from-teal-50/80 to-teal-50/30 border border-teal-100/40 text-center relative overflow-hidden">
              <div className="w-9 h-9 rounded-xl bg-teal-500/10 flex items-center justify-center mb-2">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0d9488" strokeWidth="2.5" strokeLinecap="round"><path d="M22 12c0 5.523-4.477 10-10 10S2 17.523 2 12 6.477 2 12 2s10 4.477 10 10z"/><path d="M12 2a10 10 0 0 1 8.5 15.3" strokeDasharray="4 3"/></svg>
              </div>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Occupancy</span>
              <span className="text-xl font-black text-slate-800 mt-0.5 seller-anim-counter">{occupancy}%</span>
            </div>

            {/* Revenue */}
            <div className="flex flex-col items-center justify-center py-4 px-2 rounded-[18px] bg-gradient-to-b from-emerald-50/80 to-emerald-50/30 border border-emerald-100/40 text-center relative overflow-hidden">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center mb-2">
                <span className="text-emerald-600 font-black text-sm">₹</span>
              </div>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Revenue</span>
              <span className="text-xl font-black text-slate-800 mt-0.5 seller-anim-counter">₹{revenue.toLocaleString("en-IN")}</span>
            </div>

            {/* Active */}
            <div className="flex flex-col items-center justify-center py-4 px-2 rounded-[18px] bg-gradient-to-b from-blue-50/80 to-blue-50/30 border border-blue-100/40 text-center relative overflow-hidden">
              <div className="w-9 h-9 rounded-xl bg-blue-500/10 flex items-center justify-center mb-2">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              </div>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Active</span>
              <span className="text-xl font-black text-slate-800 mt-0.5 seller-anim-counter">{activeSlots}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════
          HERO CTA — Walk-In Booking premium card
         ═══════════════════════════════════════════════ */}
      <div className="px-5 mt-5 shrink-0 seller-anim-fade-up seller-anim-delay-2">
        <button
          type="button"
          onClick={() => go("walkin-booking")}
          className="w-full bg-[#0f172a] rounded-[22px] p-5 shadow-xl shadow-slate-900/10 border border-slate-800/60 text-white relative overflow-hidden group text-left seller-anim-glow hover:border-teal-500/30 transition-all duration-300"
        >
          {/* Shimmer overlay */}
          <div className="absolute inset-0 seller-shimmer-bg pointer-events-none rounded-[22px]" />

          <div className="relative z-10 flex items-center gap-4">
            {/* Icon */}
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-500/20 to-teal-500/5 flex items-center justify-center border border-teal-500/15 shrink-0 group-hover:scale-105 transition-transform duration-300">
              <FaParking className="text-teal-400 text-xl" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1 bg-teal-500/15 text-teal-400 font-extrabold uppercase text-[9px] tracking-[0.15em] px-2 py-[3px] rounded-full border border-teal-500/10">
                  <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-pulse" />
                  LIVE
                </span>
              </div>
              <h2 className="text-base font-extrabold tracking-tight text-white leading-snug">Walk-In Booking</h2>
              <p className="text-slate-500 text-[11px] font-semibold mt-0.5">Check-in a visitor at your gate instantly</p>
            </div>

            {/* Arrow */}
            <div className="w-10 h-10 rounded-xl bg-teal-500 flex items-center justify-center shrink-0 group-hover:bg-teal-400 transition-colors shadow-lg shadow-teal-500/25">
              <FaArrowRight className="text-white text-xs" />
            </div>
          </div>
        </button>
      </div>

      {/* ═══════════════════════════════════════════════
          QUICK ACTIONS — Premium grid with gradient icons
         ═══════════════════════════════════════════════ */}
      <div className="flex-1 px-5 pt-7 pb-24 overflow-y-auto">
        {/* Section header */}
        <div className="flex justify-between items-center mb-5 seller-anim-fade-up seller-anim-delay-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-800 tracking-tight">Quick Actions</h3>
            <p className="text-[11px] text-slate-400 font-medium mt-0.5">Navigate to any feature</p>
          </div>
          <button
            type="button"
            onClick={() => go("dashboard")}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-500 text-[11px] font-bold rounded-xl transition active:scale-95"
          >
            View All
            <FaArrowRight className="text-[8px]" />
          </button>
        </div>

        {/* Grid */}
        <div className="grid grid-cols-4 gap-3">
          {quickActions.map((item, i) => {
            const Icon = item.icon;
            const lines = item.label.split("\n");
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => go(item.page)}
                className={`seller-anim-fade-up seller-anim-delay-${Math.min(i + 1, 8)} flex flex-col items-center text-center justify-center py-4 px-1 rounded-[20px] ${item.bg} border border-slate-100/60 hover:shadow-md hover:-translate-y-1 active:scale-[0.96] transition-all duration-200 ring-1 ${item.ring} min-h-[100px] group`}
              >
                <div className={`w-10 h-10 rounded-[14px] bg-gradient-to-br ${item.gradient} flex items-center justify-center text-white text-sm mb-2.5 shadow-sm group-hover:shadow-md group-hover:scale-110 transition-all duration-200`}>
                  <Icon />
                </div>
                <span className="text-[10px] font-bold text-slate-600 leading-tight">
                  {lines.map((line, j) => (
                    <React.Fragment key={j}>
                      {line}
                      {j < lines.length - 1 && <br />}
                    </React.Fragment>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════
          FOOTER — Brand watermark
         ═══════════════════════════════════════════════ */}
      <div className="w-full flex flex-col items-center justify-center pt-6 pb-24 relative select-none">
        {/* Hashtag */}
        <h4 className="text-lg font-extrabold italic text-slate-300 tracking-tight">#ParkYourVehicles</h4>
        <div className="flex items-center gap-1.5 mt-1.5 text-[11px] text-slate-400 font-semibold">
          <span>🇮🇳</span>
          <span>Made for India</span>
        </div>

        {/* Vector Watermark */}
        <div className="w-full max-w-xs mt-5 opacity-[0.12] px-6">
          <svg className="w-full h-14 text-slate-400" viewBox="0 0 400 100" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M 280 80 C 272 80, 265 75, 265 67 C 265 59, 272 54, 282 54 C 290 54, 298 62, 298 70 L 310 70 M 310 70 C 310 62, 318 58, 326 58 C 334 58, 338 66, 338 74 M 280 80 L 338 80" />
            <circle cx="284" cy="74" r="6" />
            <circle cx="328" cy="74" r="6" />
            <path d="M 60 80 L 140 80 M 60 80 C 55 80, 50 75, 50 70 L 50 60 C 50 55, 55 50, 65 50 L 80 50 L 92 40 L 122 40 L 132 50 L 142 50 C 147 50, 152 55, 152 60 L 152 70 C 152 75, 147 80, 142 80" />
            <circle cx="78" cy="80" r="10" />
            <circle cx="124" cy="80" r="10" />
            <circle cx="205" cy="35" r="11" strokeDasharray="3,3" />
            <text x="201" y="39" fontSize="11" fontWeight="bold" fontFamily="sans-serif" fill="currentColor">P</text>
            <circle cx="365" cy="45" r="11" strokeDasharray="3,3" />
            <text x="361" y="49" fontSize="11" fontWeight="bold" fontFamily="sans-serif" fill="currentColor">P</text>
          </svg>
        </div>

        {/* Powered by */}
        <div className="mt-6 flex flex-col items-center">
          <div className="text-[8px] uppercase tracking-[0.2em] text-slate-300 font-extrabold mb-2">Powered by</div>
          <div className="bg-gradient-to-b from-[#C2272D] to-[#a82025] rounded-lg overflow-hidden flex flex-col items-center justify-center w-28 shadow-md shadow-red-900/20 border border-red-800/30">
            <div className="text-white text-[15px] font-black tracking-[0.25em] pt-1.5 pb-0.5 leading-none">SLOG</div>
            <div className="w-full h-[1px] bg-white/20" />
            <div className="text-white/80 text-[6.5px] font-extrabold tracking-tight py-1 w-full text-center">SOLUTIONS PVT. LTD.</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SellerFront;
