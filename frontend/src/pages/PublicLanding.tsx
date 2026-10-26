import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Car,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  DoorOpen,
  ExternalLink,
  LocateFixed,
  MapPin,
  MapPinSearch,
  Navigation,
  Search,
  ShieldCheck,
  Star,
  Store,
  X,
} from "lucide-react";
import appLogo from "../assest/app_logo.png";
import icoBookParking from "../assest/book_parking.png";
import icoMyVehicles from "../assest/my_vehicles.png";
import icoTicket from "../assest/ticket.png";
import icoProfile from "../assest/profile.png";
import park1PageImg from "../assest/park1page.png";
import lightingImg from "../assest/lighting.png";
import { useTranslation } from "react-i18next";

export default function PublicLanding() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [appModal, setAppModal] = useState<{ isOpen: boolean; platform: "google" | "apple" }>({
    isOpen: false,
    platform: "google",
  });

  const reveal = (delay = 0) =>
    reduceMotion
      ? {}
      : {
        initial: { opacity: 0, y: 20 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true },
        transition: { duration: 0.55, delay },
      };

  const beginLogin = () => navigate("/login");
  const beginRegister = () => navigate("/register");

  return (
    <main className="min-h-screen bg-[#080c14] text-white font-sans">
      {/* ─────────────────────────── HERO SECTION ─────────────────────────── */}
      <section className="relative w-full min-h-[92vh] overflow-hidden flex items-center" style={{ isolation: 'isolate' }}>
        {/* Background image */}
        <div className="absolute inset-0 select-none pointer-events-none">
          <img
            src={park1PageImg}
            alt="Sleek car in a dark parking garage with glowing red P sign"
            className="h-full w-full object-cover object-center"
          />
          {/* gradient overlays */}
          <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/40 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080c14] via-transparent to-transparent" />
        </div>

        {/* ── Top badge ── */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="absolute top-6 left-5 sm:left-10 lg:left-16 z-20"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 backdrop-blur-md px-4 py-1.5 text-[11px] font-bold text-white/80 tracking-wide">
            <MapPinSearch size={12} className="text-rose-400 animate-pulse" />
            {t("landing.badge")}
          </div>
        </motion.div>

        {/* ── Main content ── */}
        <div className="relative z-10 w-full px-5 sm:px-10 lg:px-16 pt-20 pb-16">
          <div className="max-w-[560px]">
            {/* Headline */}
            <motion.h1
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="text-[42px] sm:text-[52px] lg:text-[60px] font-black tracking-[-0.04em] leading-[1.06] text-white"
            >
              {t("landing.heroTitle1")} <span className="text-rose-500">{t("landing.heroTitleAccent1")}</span>
              <br />
              {t("landing.heroTitle2")} <span className="text-rose-500">{t("landing.heroTitleAccent2")}</span>
            </motion.h1>

            {/* Sub-description with left accent bar */}
            <motion.div
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.55, delay: 0.15 }}
              className="mt-5 flex gap-3"
            >
              <div className="w-[3px] rounded-full bg-rose-500 shrink-0 self-stretch" />
              <p className="text-[14px] leading-[1.7] text-white/60 font-medium max-w-sm">
                {t("landing.heroSubtitle")}
              </p>
            </motion.div>

            {/* CTA Buttons */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.28 }}
              className="mt-8 flex flex-wrap items-center gap-3"
            >
              <button
                onClick={beginLogin}
                className="inline-flex items-center gap-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 px-6 py-3 text-[13px] font-black text-white shadow-lg shadow-rose-600/40 transition-all hover:scale-[1.03] active:scale-[0.97]"
              >
                <Search size={15} />
                {t("landing.findParkingBtn")}
                <ArrowRight size={14} />
              </button>
              <button
                onClick={beginRegister}
                className="inline-flex items-center gap-2.5 rounded-2xl border border-white/20 bg-white/10 backdrop-blur-sm hover:bg-white/20 px-6 py-3 text-[13px] font-black text-white transition-all hover:scale-[1.03] active:scale-[0.97]"
              >
                <Store size={15} />
                {t("landing.listSpaceBtn")}
              </button>
            </motion.div>

            {/* Feature strip */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.45 }}
              className="mt-10 flex flex-wrap items-center gap-6"
            >
              {[
                { icon: Clock, label: "Real-time Availability", sub: "Live parking updates" },
                { icon: ShieldCheck, label: "Secure Booking", sub: "100% secure payments" },
                { icon: Navigation, label: "Easy Navigation", sub: "Direct to your spot" },
              ].map((f) => (
                <div key={f.label} className="flex items-center gap-2">
                  <f.icon size={14} className="text-rose-400 shrink-0" />
                  <div>
                    <p className="text-[11px] font-black text-white leading-tight">{f.label}</p>
                    <p className="text-[10px] text-white/45 font-medium">{f.sub}</p>
                  </div>
                </div>
              ))}
            </motion.div>
          </div>
        </div>
      </section>

      {/* ─────────────────── PLATFORM SECTION ─────────────────── */}
      <section className="relative w-full overflow-hidden px-5 py-20 sm:px-10 sm:py-28 lg:px-16 border-t border-white/5">
        {/* Background */}
        <div className="absolute inset-0 pointer-events-none select-none">
          <img src={lightingImg} alt="" className="h-full w-full object-cover object-center" />
          <div className="absolute inset-0 bg-black/78" />
        </div>

        <div className="relative z-10 w-full text-center mb-14">
          <motion.p {...reveal()} className="text-[11px] font-black uppercase tracking-[0.22em] text-rose-400">
            Choose Your Platform Role
          </motion.p>
          <motion.h2 {...reveal(0.08)} className="mt-3 text-[32px] sm:text-[40px] lg:text-[46px] font-black tracking-[-0.04em] text-white leading-tight">
            Built for Both Drivers <br className="hidden sm:block" />& Space Owners
          </motion.h2>
        </div>

        <div className="relative z-10 grid gap-8 md:grid-cols-2 w-full max-w-6xl mx-auto">
          {/* Buyer Card */}
          <motion.div
            {...reveal(0.1)}
            className="group rounded-3xl border border-rose-500/20 bg-gradient-to-b from-[#0f0c1a] via-rose-950/15 to-[#0f0c1a] p-8 hover:border-rose-500/40 transition-all duration-300"
          >
            <div className="flex items-center gap-3 mb-6">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-rose-500/15 border border-rose-500/25 text-rose-400">
                <Car size={22} />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-rose-400">Buyer Platform</p>
                <h3 className="text-[18px] font-black text-white mt-0.5">For Drivers & Commuters</h3>
              </div>
            </div>
            <ul className="space-y-3">
              {[
                "Search & reserve parking near work, home, or events",
                "Real-time slot availability & transparent hourly pricing",
                "Turn-by-turn map navigation directly to parking entrance",
                "Instant digital passes & cashless UPI/card payments",
              ].map((item) => (
                <li key={item} className="flex items-start gap-3 text-[12px] text-white/60 font-medium">
                  <CheckCircle2 size={13} className="text-rose-400 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <button
              onClick={beginLogin}
              className="mt-8 w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-[13px] font-black text-white transition-all shadow-lg shadow-rose-600/25 hover:scale-[1.02] active:scale-[0.98]"
            >
              Explore Driver Portal <ArrowRight size={15} />
            </button>
          </motion.div>

          {/* Seller Card */}
          <motion.div
            {...reveal(0.18)}
            className="group rounded-3xl border border-teal-500/20 bg-gradient-to-b from-[#0a1210] via-teal-950/15 to-[#0a1210] p-8 hover:border-teal-500/40 transition-all duration-300"
          >
            <div className="flex items-center gap-3 mb-6">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-teal-500/15 border border-teal-500/25 text-teal-400">
                <Store size={22} />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-teal-400">Seller Platform</p>
                <h3 className="text-[18px] font-black text-white mt-0.5">For Space Owners & Hosts</h3>
              </div>
            </div>
            <ul className="space-y-3">
              {[
                "Monetize driveways, garages, residential or commercial lots",
                "Check in walk-in visitors with instant QR receipts",
                "Set custom hourly or monthly subscription rates",
                "Track daily earnings and receive direct bank payouts",
              ].map((item) => (
                <li key={item} className="flex items-start gap-3 text-[12px] text-white/60 font-medium">
                  <CheckCircle2 size={13} className="text-teal-400 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <button
              onClick={beginRegister}
              className="mt-8 w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-teal-500 hover:bg-teal-400 text-[13px] font-black text-slate-950 transition-all shadow-lg shadow-teal-500/20 hover:scale-[1.02] active:scale-[0.98]"
            >
              Start Earning as Partner <ArrowRight size={15} />
            </button>
          </motion.div>
        </div>
      </section>

      {/* ─────────────────── FEATURES GRID ─────────────────── */}
      <section className="bg-[#080c14] px-5 py-20 sm:px-10 sm:py-28 lg:px-16 border-t border-white/5">
        <div className="text-center mb-14">
          <motion.p {...reveal()} className="text-[11px] font-black uppercase tracking-[0.22em] text-teal-400">
            Platform Excellence
          </motion.p>
          <motion.h2 {...reveal(0.08)} className="mt-3 text-[28px] sm:text-[36px] font-black tracking-[-0.04em] text-white">
            Everything you need for smart mobility
          </motion.h2>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4 max-w-6xl mx-auto">
          {[
            { icon: LocateFixed, label: "Live Driver Discovery", desc: "Drivers find open spaces, check hourly rates, and reserve before leaving home.", color: "rose" },
            { icon: CircleDollarSign, label: "Owner Passive Income", desc: "Turn unused driveways, garages, or commercial lots into daily revenue.", color: "teal" },
            { icon: ShieldCheck, label: "Verified Listings", desc: "All spaces undergo verification for max safety and smooth parking experiences.", color: "indigo" },
            { icon: DoorOpen, label: "Walk-in & Digital Passes", desc: "Sellers check in walk-in visitors while drivers use instant digital access passes.", color: "amber" },
          ].map((item, i) => {
            const colorMap: Record<string, string> = {
              rose: "bg-rose-500/15 border-rose-500/25 text-rose-400",
              teal: "bg-teal-500/15 border-teal-500/25 text-teal-400",
              indigo: "bg-indigo-500/15 border-indigo-500/25 text-indigo-400",
              amber: "bg-amber-500/15 border-amber-500/25 text-amber-400",
            };
            return (
              <motion.div
                key={item.label}
                {...reveal(0.08 * i)}
                className="rounded-3xl border border-white/8 bg-white/[0.04] p-7 hover:-translate-y-1.5 hover:border-white/15 transition-all duration-300"
              >
                <div className={`grid h-11 w-11 place-items-center rounded-2xl border ${colorMap[item.color]}`}>
                  <item.icon size={20} />
                </div>
                <h3 className="mt-5 text-[15px] font-black text-white tracking-tight">{item.label}</h3>
                <p className="mt-2 text-[12px] leading-[1.65] text-white/45 font-medium">{item.desc}</p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* ─────────────────── MOBILE APP SECTION ─────────────────── */}
      <section className="relative overflow-hidden bg-[#080c14] px-5 py-20 sm:px-10 sm:py-28 lg:px-16 border-t border-white/5">
        <div className="pointer-events-none absolute -left-40 top-0 h-[500px] w-[500px] rounded-full bg-rose-500/10 blur-[140px]" />
        <div className="pointer-events-none absolute -bottom-20 right-0 h-80 w-80 rounded-full bg-teal-500/10 blur-[120px]" />

        <div className="relative grid items-center gap-12 lg:grid-cols-[1.2fr_0.8fr] max-w-6xl mx-auto">
          <div>
            <motion.div {...reveal()} className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-4 py-1.5 text-[11px] font-bold text-rose-400 backdrop-blur-md">
              NOW ON MOBILE
            </motion.div>
            <motion.h2 {...reveal(0.08)} className="mt-4 text-[36px] sm:text-[44px] font-black tracking-[-0.04em] text-white leading-tight">
              Manage Your<br />Parking Easily
            </motion.h2>
            <motion.p {...reveal(0.15)} className="mt-4 text-[14px] leading-[1.7] text-white/50 font-medium max-w-md">
              Track bookings, earnings & slot availability — all from your pocket. Available free on Android and iOS.
            </motion.p>

            <motion.div {...reveal(0.2)} className="mt-6 grid grid-cols-2 gap-3 max-w-sm">
              {[
                { label: "Buyer Driver App", color: "rose" },
                { label: "Seller Partner App", color: "teal" },
                { label: "Live Slot Updates", color: "white" },
                { label: "Walk-in Check-in", color: "white" },
              ].map((chip) => (
                <div
                  key={chip.label}
                  className={`flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-[11px] font-bold ${chip.color === "rose"
                    ? "border-rose-500/20 bg-rose-500/10 text-rose-300"
                    : chip.color === "teal"
                      ? "border-teal-500/20 bg-teal-500/10 text-teal-300"
                      : "border-white/10 bg-white/5 text-white/70"
                    }`}
                >
                  <CheckCircle2 size={13} className={chip.color === "rose" ? "text-rose-400" : chip.color === "teal" ? "text-teal-400" : "text-emerald-400"} />
                  {chip.label}
                </div>
              ))}
            </motion.div>

            <motion.div {...reveal(0.28)} className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setAppModal({ isOpen: true, platform: "google" })}
                className="flex items-center gap-3.5 rounded-2xl bg-white/8 hover:bg-white/15 border border-white/12 px-5 py-3 transition-all hover:scale-[1.02]"
              >
                <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="none">
                  <path d="M3.18 1.42C2.8 1.75 2.57 2.3 2.57 3.04v17.92c0 .74.23 1.29.61 1.62l.09.08 10.04-10.04v-.24L3.27 1.34l-.09.08z" fill="#EA4335" />
                  <path d="M16.62 15.97l-3.35-3.35v-.24l3.35-3.35.08.04 3.97 2.26c1.13.64 1.13 1.7 0 2.34l-3.97 2.26-.08.04z" fill="#FBBC04" />
                  <path d="M16.7 15.93L13.27 12.5 3.18 22.58c.37.4.98.44 1.67.05l11.85-6.7z" fill="#34A853" />
                  <path d="M16.7 8.07L4.85 1.37C4.16.98 3.55 1.02 3.18 1.42l10.09 10.08 3.43-3.43z" fill="#4285F4" />
                </svg>
                <div>
                  <p className="text-[9px] font-bold text-white/40 uppercase tracking-wider">Get it on</p>
                  <p className="text-[13px] font-black text-white">Google Play</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setAppModal({ isOpen: true, platform: "apple" })}
                className="flex items-center gap-3.5 rounded-2xl bg-white/8 hover:bg-white/15 border border-white/12 px-5 py-3 transition-all hover:scale-[1.02]"
              >
                <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-white" fill="currentColor">
                  <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
                </svg>
                <div>
                  <p className="text-[9px] font-bold text-white/40 uppercase tracking-wider">Download on</p>
                  <p className="text-[13px] font-black text-white">App Store</p>
                </div>
              </button>
            </motion.div>
          </div>

          {/* Phone mockup */}
          <motion.div {...reveal(0.2)} className="flex justify-center lg:justify-end">
            <div
              className="relative overflow-hidden rounded-[38px] border-[5px] border-slate-800 bg-slate-950 shadow-[0_40px_80px_rgba(0,0,0,0.9)]"
              style={{ width: 248, height: 468 }}
            >
              <div className="absolute left-1/2 top-0 z-20 h-5 w-24 -translate-x-1/2 rounded-b-xl bg-black border-b border-x border-slate-800" />
              <div className="flex h-[40%] flex-col justify-end bg-gradient-to-br from-rose-600 via-red-600 to-rose-700 p-4 text-white">
                <div className="mb-1.5 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[8px] font-black uppercase tracking-wider">
                  Buyer & Seller
                </div>
                <div className="mb-1 flex items-center gap-1.5">
                  <img src={appLogo} alt="" className="h-6 w-6 rounded-md shadow border border-white/20" />
                  <span className="text-[11px] font-black">ParkYourVehicle</span>
                </div>
                <h3 className="text-[14px] font-black leading-tight">Manage Your<br />Parking Spaces</h3>
                <p className="mt-0.5 text-[8px] text-white/75">Track bookings, earnings & availability</p>
              </div>
              <div className="p-3 space-y-2.5 bg-slate-950 h-[60%] overflow-hidden">
                <div className="rounded-xl bg-slate-900 border border-slate-800 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[7px] font-black uppercase tracking-wider text-rose-400">Instant Booking</span>
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  </div>
                  <p className="mt-0.5 text-[11px] font-black text-white">Walk-In Parking</p>
                  <button className="mt-2 w-full rounded-lg bg-gradient-to-r from-red-600 to-rose-600 py-1 text-[9px] font-black text-white">Book Now</button>
                </div>
                <div className="flex items-center justify-between px-1">
                  <span className="text-[10px] font-black text-white">Quick Actions</span>
                  <span className="text-[8px] font-bold text-slate-500">See all ›</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { icon: icoBookParking, label: "Book" },
                    { icon: icoMyVehicles, label: "Vehicles" },
                    { icon: icoTicket, label: "Passes" },
                    { icon: icoProfile, label: "Profile" },
                  ].map((item) => (
                    <div key={item.label} className="flex flex-col items-center gap-1 rounded-xl bg-slate-900 border border-slate-800/80 p-2">
                      <img src={item.icon} alt="" className="h-5 w-5 object-contain" />
                      <span className="text-[8px] font-bold text-slate-400">{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ─────────────────── FOOTER ─────────────────── */}
      <footer className="w-full flex flex-wrap items-center justify-between gap-3 px-5 py-8 text-[11px] font-medium text-white/30 sm:px-10 lg:px-16 border-t border-white/5">
        <span>© {new Date().getFullYear()} ParkYourVehicle. All rights reserved.</span>
        <div className="flex items-center gap-2">
          <Star size={12} className="fill-amber-400 text-amber-400" />
          <span>Parking experiences built around drivers & hosts.</span>
        </div>
      </footer>

      {/* ─────────────────── APP MODAL ─────────────────── */}
      {appModal.isOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 backdrop-blur-md bg-black/80"
          onClick={() => setAppModal({ isOpen: false, platform: "google" })}
        >
          <div
            className="relative w-full max-w-md rounded-3xl border border-slate-700/60 bg-slate-900 p-6 shadow-2xl text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setAppModal({ isOpen: false, platform: "google" })}
              className="absolute right-5 top-5 rounded-full bg-slate-800 p-2 text-slate-400 hover:bg-slate-700 hover:text-white transition"
            >
              <X size={16} />
            </button>
            <div className="flex items-center gap-3 mb-6">
              <div className="grid h-11 w-11 place-items-center rounded-2xl bg-white/10 border border-white/15">
                {appModal.platform === "google" ? (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
                    <path d="M3.18 1.42C2.8 1.75 2.57 2.3 2.57 3.04v17.92c0 .74.23 1.29.61 1.62l.09.08 10.04-10.04v-.24L3.27 1.34l-.09.08z" fill="#EA4335" />
                    <path d="M16.62 15.97l-3.35-3.35v-.24l3.35-3.35.08.04 3.97 2.26c1.13.64 1.13 1.7 0 2.34l-3.97 2.26-.08.04z" fill="#FBBC04" />
                    <path d="M16.7 15.93L13.27 12.5 3.18 22.58c.37.4.98.44 1.67.05l11.85-6.7z" fill="#34A853" />
                    <path d="M16.7 8.07L4.85 1.37C4.16.98 3.55 1.02 3.18 1.42l10.09 10.08 3.43-3.43z" fill="#4285F4" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="h-5 w-5 fill-white">
                    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
                  </svg>
                )}
              </div>
              <div>
                <h3 className="text-[16px] font-extrabold">
                  Get for {appModal.platform === "google" ? "Android (Google Play)" : "iOS (App Store)"}
                </h3>
                <p className="text-[11px] text-white/40 mt-0.5">Select your app role to continue:</p>
              </div>
            </div>

            <div className="space-y-3">
              <a
                href={appModal.platform === "google" ? "https://play.google.com/store/apps/details?id=com.slog.parkyourvehicle" : "https://apps.apple.com/in/app/parkyourvehicle/id6766825888"}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setAppModal({ isOpen: false, platform: "google" })}
                className="group flex items-center justify-between rounded-2xl border border-indigo-500/30 bg-indigo-950/40 p-4 hover:border-indigo-400 hover:bg-indigo-900/50 transition"
              >
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    <Car size={18} />
                  </div>
                  <div>
                    <p className="text-[13px] font-bold text-white">Buyer App <span className="text-[10px] font-bold text-indigo-300 ml-1">Driver</span></p>
                    <p className="text-[11px] text-white/40 mt-0.5">Find & book parking spaces</p>
                  </div>
                </div>
                <div className="grid h-7 w-7 place-items-center rounded-xl bg-indigo-600 text-white group-hover:scale-105 transition">
                  <ExternalLink size={13} />
                </div>
              </a>
              <a
                href={appModal.platform === "google" ? "https://play.google.com/store/apps/details?id=com.app.parkyourvehicles_seller" : "https://apps.apple.com/in/app/parkyourvehicle-seller/id6765592999"}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setAppModal({ isOpen: false, platform: "google" })}
                className="group flex items-center justify-between rounded-2xl border border-teal-500/30 bg-teal-950/40 p-4 hover:border-teal-400 hover:bg-teal-900/50 transition"
              >
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-teal-500/20 text-teal-300 border border-teal-500/30">
                    <Store size={18} />
                  </div>
                  <div>
                    <p className="text-[13px] font-bold text-white">Seller App <span className="text-[10px] font-bold text-teal-300 ml-1">Partner</span></p>
                    <p className="text-[11px] text-white/40 mt-0.5">Manage listings, walk-ins & earnings</p>
                  </div>
                </div>
                <div className="grid h-7 w-7 place-items-center rounded-xl bg-teal-500 text-slate-950 font-bold group-hover:scale-105 transition">
                  <ExternalLink size={13} />
                </div>
              </a>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
